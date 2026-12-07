import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'config',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Dummy secrets so importing the env singleton (parsed at module top)
    // succeeds under test; missing-secret behavior is asserted via parseEnv({}).
    env: {
      JINA_API_KEY: 'test-jina-key',
      PB_SERVICE_EMAIL: 'test@example.com',
      PB_SERVICE_PASSWORD: 'test-password',
      GROQ_API_KEY: 'test-groq-key',
          DISCORD_TOKEN: 'test-discord-token',
    },
  },
});
