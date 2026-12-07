// Application-layer auth for /api/* routes (G-07-WR-01).
//
// Cloudflare Access is the outer gate (D-04); this is defense-in-depth. Two
// request shapes are legitimate:
//   1. Tunneled traffic: `cf-ray` present → require the Access identity header
//      to equal ACCESS_OWNER_EMAIL.
//   2. Local dev: no `cf-ray` → allow only a loopback peer address.
// Anything else fails closed. A request that reaches the origin without the
// Cloudflare edge headers must never be trusted just because a header is absent.

import type { Env } from '@zod/config';

export interface AuthRequest {
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

/** IPv4/IPv6 loopback peers used by the local dashboard. */
export function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false;
  if (address === '::1') return true;
  if (address.startsWith('127.')) return true;
  // IPv4-mapped IPv6 (Node reports this on dual-stack sockets).
  if (address.startsWith('::ffff:127.')) return true;
  return false;
}

export function authorizeApi(req: AuthRequest, env: Pick<Env, 'ACCESS_OWNER_EMAIL'>): boolean {
  const cfRay = req.headers['cf-ray'];
  if (cfRay) {
    const email = req.headers['cf-access-authenticated-user-email'];
    return typeof email === 'string' && email === env.ACCESS_OWNER_EMAIL;
  }
  return isLoopbackAddress(req.socket?.remoteAddress);
}
