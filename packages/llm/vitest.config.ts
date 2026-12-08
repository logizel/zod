import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

const here = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    name: 'llm',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Dummy secrets so the env singleton (parsed at module top) constructs
    // under test; missing-secret behavior is asserted via parseEnv({}).
    // Optional LLM keys are pinned empty so the ladder tests are hermetic and
    // never pick up a developer's real .env (dotenv does not override these).
    env: {
      JINA_API_KEY: 'test-jina-key',
      GROQ_API_KEY: 'test-groq-key',
          DISCORD_TOKEN: 'test-discord-token',
          MISTRAL_API_KEY: '',
      ZAI_API_KEY: '',
      NVIDIA_API_KEY: '',
      OPENROUTER_API_KEY: '',
    },
  },
  resolve: {
    alias: {
      '@zod/config': resolve(here, '../config/src/env.ts'),
      '@zod/neon-db$': resolve(here, '../neon-db/src/index.ts'),
      '@zod/neon-db/schema': resolve(here, '../neon-db/src/schema.ts'),
      '@zod/neon-db/scratchpad': resolve(here, '../neon-db/src/scratchpad.ts'),
      '@zod/neon-db/telemetry': resolve(here, '../neon-db/src/telemetry.ts'),
      '@zod/logger': resolve(here, '../logger/src/index.ts'),
      '@zod/scheduler-registry': resolve(here, '../scheduler/src/registry.ts'),
    },
  },
});
