import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fetch, _resetJinaCoolingForTests } from './fetch.js';

const browserFetch = vi.hoisted(() =>
  vi.fn(async (url: string) => `<html><body><main><h1>Browser page</h1><p>browser:${url} ${'b'.repeat(300)}</p></main></body></html>`),
);

const SUBSTANTIVE_HTML = `<html><head><title>Hackathon 2026</title></head><body><main>
  <h1>Hackathon 2026</h1>
  <p>Join the online hackathon with a verified cash prize of INR 2,00,000.</p>
  <p>${'Build something useful for developers. '.repeat(20)}</p>
</main></body></html>`;

/** Fetch stub that routes by exact URL and fails loud on unexpected calls. */
function stubFetch(routes: Record<string, () => unknown>): ReturnType<typeof vi.fn> {
  const mock = vi.fn(async (input: unknown) => {
    const url = String(input);
    const handler = routes[url];
    if (!handler) throw new Error(`unexpected fetch: ${url}`);
    return handler();
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}

function htmlResponse(html: string): unknown {
  return {
    ok: true,
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'text/html; charset=utf-8' : null) },
    text: async () => html,
  };
}

function textResponse(text: string): unknown {
  return {
    ok: true,
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'text/plain' : null) },
    text: async () => text,
  };
}

function httpError(status: number): unknown {
  return {
    ok: false,
    status,
    headers: { get: () => null },
    text: async () => '',
  };
}

describe('fetch facade', () => {
  beforeEach(() => {
    _resetJinaCoolingForTests();
    browserFetch.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('returns direct source on substantive plain HTML without calling Jina', async () => {
    const mock = stubFetch({ 'https://example.com/event': () => htmlResponse(SUBSTANTIVE_HTML) });

    const res = await fetch('https://example.com/event');

    expect(res.source).toBe('direct');
    expect(res.markdown).toContain('Hackathon 2026');
    expect(mock).toHaveBeenCalledTimes(1);
    expect(browserFetch).not.toHaveBeenCalled();
  });

  it('falls to Jina when the direct response is not textual content', async () => {
    stubFetch({
      // No content-type → direct path refuses to guess and falls through.
      'https://example.com/event': () => ({
        ok: true,
        status: 200,
        headers: { get: () => null },
        text: async () => 'binary-ish',
      }),
      'https://r.jina.ai/https://example.com/event': () => textResponse('y'.repeat(600)),
    });

    const res = await fetch('https://example.com/event');

    expect(res.source).toBe('jina');
    expect(browserFetch).not.toHaveBeenCalled();
  });

  it('falls to Jina when direct HTML is a thin JS shell', async () => {
    stubFetch({
      'https://example.com/shell': () =>
        htmlResponse('<html><body><div id="root">Loading…</div><script>app()</script></body></html>'),
      'https://r.jina.ai/https://example.com/shell': () => textResponse('z'.repeat(600)),
    });

    const res = await fetch('https://example.com/shell');

    expect(res.source).toBe('jina');
  });

  it('falls to the injected browser fetcher on Jina HTTP error', async () => {
    stubFetch({
      'https://example.com/err': () => httpError(403),
      'https://r.jina.ai/https://example.com/err': () => httpError(500),
    });

    const res = await fetch('https://example.com/err', { fetchViaBrowser: browserFetch });

    expect(res.source).toBe('browser');
    expect(browserFetch).toHaveBeenCalledWith('https://example.com/err');
  });

  it('accepts the legacy function form as the browser fetcher', async () => {
    stubFetch({
      'https://example.com/legacy': () => httpError(403),
      'https://r.jina.ai/https://example.com/legacy': () => httpError(500),
    });

    const res = await fetch('https://example.com/legacy', browserFetch);

    expect(res.source).toBe('browser');
    expect(browserFetch).toHaveBeenCalled();
  });

  it('refuses to launch a browser when no fetcher was injected', async () => {
    stubFetch({
      'https://example.com/no-browser': () => httpError(403),
      'https://r.jina.ai/https://example.com/no-browser': () => httpError(500),
    });

    await expect(fetch('https://example.com/no-browser')).rejects.toThrow(
      /browser fetcher not configured/,
    );
  });

  it('throttles 402 and parks Jina for 60s', async () => {
    const mock = stubFetch({
      'https://example.com/t': () => httpError(402),
      'https://r.jina.ai/https://example.com/t': () => httpError(402),
      // Second call: direct fails, Jina is cooling (not called), browser serves.
      'https://example.com/t2': () => httpError(402),
    });

    const res1 = await fetch('https://example.com/t', { fetchViaBrowser: browserFetch });
    expect(res1.source).toBe('browser');

    const res2 = await fetch('https://example.com/t2', { fetchViaBrowser: browserFetch });
    expect(res2.source).toBe('browser');
    // Direct on t2 + Jina on t only; Jina is skipped for t2.
    expect(mock.mock.calls.map((c) => String(c[0]))).not.toContain(
      'https://r.jina.ai/https://example.com/t2',
    );
  });

  it('rejects SSRF private URLs before any fetch', async () => {
    const mock = stubFetch({});
    for (const u of ['http://127.0.0.1/x', 'http://localhost/x', 'http://169.254.169.254/latest']) {
      await expect(fetch(u)).rejects.toThrow(/private|SSRF/i);
    }
    expect(mock).not.toHaveBeenCalled();
    expect(browserFetch).not.toHaveBeenCalled();
  });
});
