// Plain-HTTP page fetch (no browser, no Jina quota).
// Lives in its own module because the facade's exported `fetch` shadows the
// global inside fetch.ts.

export const DIRECT_MIN_MARKDOWN_CHARS = 200;
const DIRECT_TIMEOUT_MS = 15_000;

const DIRECT_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const DIRECT_ACCEPT = 'text/html,application/xhtml+xml,text/plain;q=0.9,text/markdown;q=0.8';

/** Fetch a page over plain HTTP. Throws when the response cannot be sanitized. */
export async function fetchDirectHtml(url: string): Promise<string> {
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: DIRECT_ACCEPT, 'User-Agent': DIRECT_USER_AGENT },
    redirect: 'follow',
    signal: AbortSignal.timeout(DIRECT_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`direct fetch failed: HTTP ${res.status}`);
  }
  const contentType = res.headers?.get?.('content-type')?.toLowerCase() ?? '';
  const textual =
    contentType.includes('text/html') ||
    contentType.includes('application/xhtml+xml') ||
    contentType.includes('text/plain') ||
    contentType.includes('text/markdown');
  if (!textual) {
    throw new Error(`direct fetch unsupported content-type: ${contentType || 'missing'}`);
  }
  return res.text();
}
