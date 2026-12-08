import { describe, expect, it } from 'vitest';
import { parseEnv } from './env.js';

const REQUIRED = {
  JINA_API_KEY: 'jina-test',
  GROQ_API_KEY: 'groq-test-key',
  DISCORD_TOKEN: 'discord-test-token',
} as const;

describe('parseEnv', () => {
  it('throws naming the missing key when required secrets are absent', () => {
    expect(() => parseEnv({})).toThrow(/JINA_API_KEY/);
  });

  it('names each missing required secret individually', () => {
    for (const key of Object.keys(REQUIRED)) {
      const { [key as keyof typeof REQUIRED]: _omitted, ...rest } = { ...REQUIRED };
      expect(() => parseEnv(rest), key).toThrow(new RegExp(key));
    }
  });

  it('applies info log-level default and empty DATABASE_URL when absent', () => {
    const parsed = parseEnv({ ...REQUIRED });
    expect(parsed.LOG_LEVEL).toBe('info');
    expect(parsed.DATABASE_URL).toBe('');
  });

  it('accepts explicit log-level and DATABASE_URL overrides', () => {
    const parsed = parseEnv({
      ...REQUIRED,
      LOG_LEVEL: 'debug',
      DATABASE_URL: 'postgres://user:pass@host/db',
    });
    expect(parsed.LOG_LEVEL).toBe('debug');
    expect(parsed.DATABASE_URL).toBe('postgres://user:pass@host/db');
  });

  it('new channel keys default to empty string when absent, parseEnv still passes', () => {
    const parsed = parseEnv({ ...REQUIRED });
    expect(parsed.DISCORD_CHANNEL_JOBS_SYS_CLOUD).toBe('');
    expect(parsed.DISCORD_CHANNEL_JOBS_GENERAL).toBe('');
    expect(parsed.DISCORD_CHANNEL_LOOT).toBe('');
  });

  it('explicitly set channel IDs are returned as configured', () => {
    const parsed = parseEnv({
      ...REQUIRED,
      DISCORD_CHANNEL_JOBS_SYS_CLOUD: '111000000000000000',
      DISCORD_CHANNEL_JOBS_GENERAL: '222000000000000000',
      DISCORD_CHANNEL_LOOT: '333000000000000000',
    });
    expect(parsed.DISCORD_CHANNEL_JOBS_SYS_CLOUD).toBe('111000000000000000');
    expect(parsed.DISCORD_CHANNEL_JOBS_GENERAL).toBe('222000000000000000');
    expect(parsed.DISCORD_CHANNEL_LOOT).toBe('333000000000000000');
  });

  it('OPERATOR_USER_IDS defaults to empty string when absent, parseEnv still passes', () => {
    const parsed = parseEnv({ ...REQUIRED });
    expect(parsed.OPERATOR_USER_IDS).toBe('');
  });

  it('explicitly set OPERATOR_USER_IDS is returned as configured', () => {
    const parsed = parseEnv({
      ...REQUIRED,
      OPERATOR_USER_IDS: '123456789,987654321',
    });
    expect(parsed.OPERATOR_USER_IDS).toBe('123456789,987654321');
  });
});
