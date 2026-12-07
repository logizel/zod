// Application-layer API auth: tunneled owner identity, loopback-only dev bypass.
import { describe, expect, it } from 'vitest';
import { authorizeApi, isLoopbackAddress } from './auth.js';

const env = { ACCESS_OWNER_EMAIL: 'owner@example.com' };

function req(
  headers: Record<string, string | undefined>,
  remoteAddress?: string,
): Parameters<typeof authorizeApi>[0] {
  return { headers, socket: { remoteAddress } };
}

describe('authorizeApi', () => {
  it('accepts a tunneled request carrying the owner identity', () => {
    expect(
      authorizeApi(
        req({ 'cf-ray': 'abc', 'cf-access-authenticated-user-email': 'owner@example.com' }, '203.0.113.9'),
        env,
      ),
    ).toBe(true);
  });

  it('rejects tunneled requests with a wrong or missing identity', () => {
    expect(
      authorizeApi(req({ 'cf-ray': 'abc', 'cf-access-authenticated-user-email': 'other@example.com' }), env),
    ).toBe(false);
    expect(authorizeApi(req({ 'cf-ray': 'abc' }), env)).toBe(false);
  });

  it('allows a loopback request without Cloudflare headers (local dev)', () => {
    expect(authorizeApi(req({}, '127.0.0.1'), env)).toBe(true);
    expect(authorizeApi(req({}, '::1'), env)).toBe(true);
    expect(authorizeApi(req({}, '::ffff:127.0.0.1'), env)).toBe(true);
  });

  it('fails closed for a non-loopback request without Cloudflare headers', () => {
    expect(authorizeApi(req({}, '203.0.113.9'), env)).toBe(false);
    expect(authorizeApi(req({}), env)).toBe(false);
  });
});

describe('isLoopbackAddress', () => {
  it('recognizes loopback forms only', () => {
    expect(isLoopbackAddress('127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('127.1.2.3')).toBe(true);
    expect(isLoopbackAddress('::1')).toBe(true);
    expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('10.0.0.1')).toBe(false);
    expect(isLoopbackAddress('::ffff:10.0.0.1')).toBe(false);
    expect(isLoopbackAddress(undefined)).toBe(false);
  });
});
