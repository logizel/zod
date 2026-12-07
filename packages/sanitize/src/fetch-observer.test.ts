// Fetch/sanitize machine-event signals (the Glass feed's fetch/sanitize rows).
import { describe, expect, it, vi, beforeEach } from 'vitest';

const browserFetch = vi.hoisted(() =>
  vi.fn(async (url: string) => `<html><body><main><h1>Browser</h1><p>browser:${url} ${'b'.repeat(300)}</p></main></body></html>`),
);

import { fetch, _resetJinaCoolingForTests, type SanitizeEvent } from './fetch.js';

function collect(): { events: SanitizeEvent[]; onEvent: (e: SanitizeEvent) => void } {
  const events: SanitizeEvent[] = [];
  return { events, onEvent: (e) => events.push(e) };
}

function stubFetch(routes: Record<string, () => unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) => {
      const handler = routes[String(input)];
      if (!handler) throw new Error(`unexpected fetch: ${String(input)}`);
      return handler();
    }),
  );
}

function htmlResponse(html: string): unknown {
  return {
    ok: true,
    status: 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'text/html' : null) },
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
  return { ok: false, status, headers: { get: () => null }, text: async () => '' };
}

describe('fetch facade machine events', () => {
  beforeEach(() => {
    _resetJinaCoolingForTests();
    browserFetch.mockClear();
  });

  it('emits fetch + sanitize events on the direct path', async () => {
    stubFetch({
      'https://example.com/direct': () =>
        htmlResponse(`<html><body><main><h1>Event</h1><p>${'Direct content. '.repeat(40)}</p></main></body></html>`),
    });
    const { events, onEvent } = collect();
    const res = await fetch('https://example.com/direct', { onEvent });

    expect(res.source).toBe('direct');
    const tools = events.map((e) => `${e.phase}:${e.tool}:${e.status}`);
    expect(tools).toContain('fetch:fetch.direct:start');
    expect(tools).toContain('fetch:fetch.direct:ok');
    expect(tools).toContain('sanitize:sanitize.direct:start');
    expect(tools).toContain('sanitize:sanitize.direct:ok');

    const sanitizeOk = events.find((e) => e.tool === 'sanitize.direct' && e.status === 'ok');
    expect(sanitizeOk?.duration_ms).toBeGreaterThanOrEqual(0);
    expect(sanitizeOk?.chars).toBeGreaterThan(0);
    expect(sanitizeOk?.capped).toBeTypeOf('boolean');
  });

  it('emits a Jina path after a direct miss', async () => {
    stubFetch({
      'https://example.com/event': () => httpError(403),
      'https://r.jina.ai/https://example.com/event': () => textResponse('y'.repeat(600)),
    });
    const { events, onEvent } = collect();
    const res = await fetch('https://example.com/event', { onEvent });

    expect(res.source).toBe('jina');
    const tools = events.map((e) => `${e.phase}:${e.tool}:${e.status}`);
    expect(tools).toContain('fetch:fetch.direct:error');
    expect(tools).toContain('fetch:fetch.jina:start');
    expect(tools).toContain('fetch:fetch.jina:ok');
    expect(tools).toContain('sanitize:sanitize.jina:start');
    expect(tools).toContain('sanitize:sanitize.jina:ok');
  });

  it('emits Jina error and browser fallback events', async () => {
    stubFetch({
      'https://example.com/err': () => httpError(403),
      'https://r.jina.ai/https://example.com/err': () => httpError(500),
    });
    const { events, onEvent } = collect();
    const res = await fetch('https://example.com/err', { onEvent, fetchViaBrowser: browserFetch });

    expect(res.source).toBe('browser');
    const tools = events.map((e) => `${e.phase}:${e.tool}:${e.status}`);
    expect(tools).toContain('fetch:fetch.jina:error');
    expect(tools).toContain('fetch:fetch.browser:ok');
    expect(tools).toContain('sanitize:sanitize.browser:ok');
  });

  it('never lets an observer failure break the fetch', async () => {
    stubFetch({
      'https://example.com/boom': () => httpError(403),
      'https://r.jina.ai/https://example.com/boom': () => textResponse('y'.repeat(600)),
    });
    const res = await fetch('https://example.com/boom', {
      onEvent: () => {
        throw new Error('observer exploded');
      },
    });
    expect(res.source).toBe('jina');
    expect(res.markdown.length).toBeGreaterThan(0);
  });
});
