import { handleBoards } from '../../../src/handlers/boards';
import { getDb } from '../../../src/lib/db';
import { createResCapture } from '../../../src/handlers/capture';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const url = new URL(request.url);
    const rows = await db.collection('opportunities').getFullList();
    const tombstones = await db.collection('tombstone_ledger').getFullList();
    const capture = createResCapture();
    handleBoards({ url: url.toString() }, capture.res, { rows, tombstones });
    const c = capture.get();
    return new Response(c.body, { status: c.status, headers: c.headers });
  } catch {
    return new Response(JSON.stringify({ error: 'upstream unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
