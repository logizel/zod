// Shared outbound-URL guard (SSRF + scheme + port).
// Lives outside @zod/sanitize so @zod/browser and portal adapters can validate
// URLs without importing the sanitizer (or each other).

export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '0.0.0.0') return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    if (a === 127) return true;
    if (a === 10) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 0) return true;
  }
  if (h.startsWith('fe80') || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('::')) {
    return true;
  }
  return false;
}

/** Validate an outbound URL: http(s) only, public host, default ports only. */
export function validateUrl(raw: string): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new Error('fetch: invalid URL');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new Error('fetch: protocol must be http or https');
  }
  if (isPrivateHost(u.hostname)) {
    throw new Error('fetch: private/loopback host refused (SSRF guard)');
  }
  const port = u.port;
  if (port !== '' && port !== '80' && port !== '443') {
    throw new Error('fetch: non-default port refused');
  }
  return u;
}
