import { handleSystem } from '../../../src/handlers/system';
import { getDb } from '../../../src/lib/db';
import { createResCapture } from '../../../src/handlers/capture';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const capture = createResCapture();
    await handleSystem(capture.res, {
      pb: db as unknown as Parameters<typeof handleSystem>[1]['pb'],
      hub: { size: 0, capacity: 2, lastEventAgeMs: 0 },
    });
    const c = capture.get();
    return new Response(c.body, { status: c.status, headers: c.headers });
  } catch {
    return new Response(JSON.stringify({ error: 'upstream unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
