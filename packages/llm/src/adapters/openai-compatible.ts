// Shared adapter for every OpenAI-compatible Tier 2 overflow provider.
// Mistral, Z.ai, NVIDIA NIM, and OpenRouter all expose the same
// /chat/completions shape, so one adapter + a provider table replaces four
// copy-pasted classes. Groq keeps its first-party SDK (Tier 1) because its
// RateLimitError type carries the Retry-After header the router relies on.

import OpenAI from 'openai';
import type { ChatMessage, ChatResult, ChatOutcome } from './groq.js';

export interface OpenAICompatibleProvider {
  /** Provider API root (the OpenAI SDK appends /chat/completions). */
  baseURL: string;
  /** Model used when the ladder does not pin one. */
  defaultModel: string;
}

/** Providers that speak the OpenAI chat-completions wire format. */
export const OPENAI_COMPATIBLE_PROVIDERS = {
  mistral: {
    baseURL: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
  },
  zai: {
    baseURL: 'https://api.z.ai/api/paas/v4',
    defaultModel: 'glm-5.2',
  },
  nvidia: {
    baseURL: 'https://integrate.api.nvidia.com/v1',
    defaultModel: 'nemotron-3.5-lightning',
  },
  openrouter: {
    baseURL: 'https://openrouter.ai/api/v1',
    defaultModel: 'meta-llama/llama-3.1-8b-instruct:free',
  },
} as const satisfies Record<string, OpenAICompatibleProvider>;

export type OpenAICompatibleProviderId = keyof typeof OPENAI_COMPATIBLE_PROVIDERS;

export function isOpenAICompatibleProvider(
  provider: string,
): provider is OpenAICompatibleProviderId {
  return provider in OPENAI_COMPATIBLE_PROVIDERS;
}

/**
 * Chat adapter for OpenAI-compatible providers.
 * Maps vendor HTTP 429/413 responses to the router's unified ChatOutcome.
 */
export class OpenAICompatibleAdapter {
  private client: OpenAI;
  private model: string;

  constructor(
    provider: OpenAICompatibleProviderId,
    apiKey: string,
    model?: string,
    baseURL?: string,
  ) {
    const preset = OPENAI_COMPATIBLE_PROVIDERS[provider];
    this.model = model ?? preset.defaultModel;
    this.client = new OpenAI({
      apiKey,
      baseURL: baseURL ?? preset.baseURL,
      maxRetries: 0, // router owns backoff; no SDK-level retry on 429
    });
  }

  async chat(messages: ChatMessage[]): Promise<ChatOutcome> {
    try {
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: messages as unknown as Parameters<OpenAI['chat']['completions']['create']>[0]['messages'],
        temperature: 0.3,
      });

      const choice = response.choices[0];
      return {
        text: choice.message.content ?? '',
        finishReason: choice.finish_reason ?? null,
        usage: response.usage
          ? {
              prompt_tokens: response.usage.prompt_tokens,
              completion_tokens: response.usage.completion_tokens,
              total_tokens: response.usage.total_tokens,
            }
          : undefined,
      };
    } catch (err: unknown) {
      const apiErr = err as { status?: number; headers?: Record<string, string | null | undefined> };

      // 429 → rate_limited with Retry-After parsing (baton-pass signal).
      if (apiErr.status === 429) {
        return { error: 'rate_limited', retryAfter: parseRetryAfter(apiErr.headers) };
      }

      // 413 length violation → shrink-or-stitch, never blind-retry.
      if (apiErr.status === 413) {
        return { error: 'length_violation' };
      }

      throw err;
    }
  }
}

function parseRetryAfter(headers?: Record<string, string | null | undefined>): number {
  const raw = headers?.['retry-after'] ?? headers?.['Retry-After'] ?? headers?.['retry_after'];
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 60; // default 60s cooldown per SWM-04
}
