import { validateUrl } from '@zod/net-guard';
import { DIRECT_MIN_MARKDOWN_CHARS, fetchDirectHtml } from './direct.js';
import { fetchViaJina, JinaFetchError } from './jina.js';
import { sanitizeHtml, sanitizeMarkdown } from './strip.js';

export type FetchSource = 'direct' | 'jina' | 'browser';

interface FacadeResult {
  markdown: string;
  capped: boolean;
  source: FetchSource;
}

export type BrowserFetcher = (url: string) => Promise<string>;

/** Fine-grained fetch/sanitize signal for the machine-glass feed. */
export interface SanitizeEvent {
  tool:
    | 'fetch.direct'
    | 'fetch.jina'
    | 'fetch.browser'
    | 'sanitize.direct'
    | 'sanitize.jina'
    | 'sanitize.browser';
  phase: 'fetch' | 'sanitize';
  status: 'start' | 'ok' | 'error';
  duration_ms?: number;
  detail?: string;
  chars?: number;
  capped?: boolean;
}

export type SanitizeObserver = (event: SanitizeEvent) => void;

export interface FetchOptions {
  /** Playwright-backed fetcher, injected by the composition root (never imported here). */
  fetchViaBrowser?: BrowserFetcher;
  /** Optional machine-event observer. */
  onEvent?: SanitizeObserver;
}

let jinaCoolingUntil = 0;

function resolveOptions(opts?: FetchOptions | BrowserFetcher): FetchOptions {
  if (typeof opts === 'function') return { fetchViaBrowser: opts };
  return opts ?? {};
}

export async function fetch(
  url: string,
  opts?: FetchOptions | BrowserFetcher,
): Promise<FacadeResult> {
  const u = validateUrl(url);
  const normalized = u.toString();
  const options = resolveOptions(opts);
  const emit = (event: SanitizeEvent): void => {
    try {
      options.onEvent?.(event);
    } catch {
      // Observability must never break fetching.
    }
  };

  const runSanitize = (
    tool: 'sanitize.direct' | 'sanitize.jina' | 'sanitize.browser',
    sanitize: () => { markdown: string; capped: boolean },
  ): { markdown: string; capped: boolean } => {
    emit({ tool, phase: 'sanitize', status: 'start' });
    const startedAt = Date.now();
    try {
      const result = sanitize();
      emit({
        tool,
        phase: 'sanitize',
        status: 'ok',
        duration_ms: Date.now() - startedAt,
        chars: result.markdown.length,
        capped: result.capped,
      });
      return result;
    } catch (err) {
      emit({
        tool,
        phase: 'sanitize',
        status: 'error',
        duration_ms: Date.now() - startedAt,
        detail: String(err),
      });
      throw err;
    }
  };

  // 1. Direct HTTP: no browser, no Jina quota. Thin/journal-only pages fall through.
  emit({ tool: 'fetch.direct', phase: 'fetch', status: 'start' });
  const directStarted = Date.now();
  try {
    const html = await fetchDirectHtml(normalized);
    const sanitized = runSanitize('sanitize.direct', () => sanitizeHtml(html));
    if (sanitized.markdown.trim().length >= DIRECT_MIN_MARKDOWN_CHARS) {
      emit({
        tool: 'fetch.direct',
        phase: 'fetch',
        status: 'ok',
        duration_ms: Date.now() - directStarted,
        chars: html.length,
      });
      return { markdown: sanitized.markdown, capped: sanitized.capped, source: 'direct' };
    }
    emit({
      tool: 'fetch.direct',
      phase: 'fetch',
      status: 'error',
      duration_ms: Date.now() - directStarted,
      detail: `thin content (${sanitized.markdown.trim().length} chars); falling through`,
    });
  } catch (err) {
    emit({
      tool: 'fetch.direct',
      phase: 'fetch',
      status: 'error',
      duration_ms: Date.now() - directStarted,
      detail: String(err),
    });
  }

  // 2. Jina Reader (X-Engine: browser renders JS-gated pages server-side).
  if (Date.now() >= jinaCoolingUntil) {
    emit({ tool: 'fetch.jina', phase: 'fetch', status: 'start' });
    const jinaStarted = Date.now();
    try {
      const body = await fetchViaJina(normalized);
      emit({
        tool: 'fetch.jina',
        phase: 'fetch',
        status: 'ok',
        duration_ms: Date.now() - jinaStarted,
        chars: body.length,
      });
      const sanitized = runSanitize('sanitize.jina', () => sanitizeMarkdown(body));
      return { markdown: sanitized.markdown, capped: sanitized.capped, source: 'jina' };
    } catch (err) {
      if (err instanceof JinaFetchError && err.throttle) {
        jinaCoolingUntil = Date.now() + 60_000;
      }
      emit({
        tool: 'fetch.jina',
        phase: 'fetch',
        status: 'error',
        duration_ms: Date.now() - jinaStarted,
        detail: String(err),
      });
    }
  } else {
    emit({ tool: 'fetch.jina', phase: 'fetch', status: 'error', detail: 'jina cooling' });
  }

  // 3. Playwright fallback, only when the composition root injected a fetcher.
  const browserFetcher = options.fetchViaBrowser;
  if (!browserFetcher) {
    const detail = 'browser fetcher not configured; refusing to launch Playwright from @zod/sanitize';
    emit({ tool: 'fetch.browser', phase: 'fetch', status: 'error', detail });
    throw new Error(`fetch: ${detail}`);
  }
  emit({ tool: 'fetch.browser', phase: 'fetch', status: 'start' });
  const browserStarted = Date.now();
  try {
    const html = await browserFetcher(normalized);
    emit({
      tool: 'fetch.browser',
      phase: 'fetch',
      status: 'ok',
      duration_ms: Date.now() - browserStarted,
    });
    const sanitized = runSanitize('sanitize.browser', () => sanitizeHtml(html));
    return { markdown: sanitized.markdown, capped: sanitized.capped, source: 'browser' };
  } catch (browserErr) {
    emit({
      tool: 'fetch.browser',
      phase: 'fetch',
      status: 'error',
      duration_ms: Date.now() - browserStarted,
      detail: String(browserErr),
    });
    throw browserErr;
  }
}

export function _resetJinaCoolingForTests(): void {
  jinaCoolingUntil = 0;
}
