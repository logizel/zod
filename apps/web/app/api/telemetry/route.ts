import { handleTelemetry } from '../../../src/handlers/telemetry';
import { getDb } from '../../../src/lib/db';
import { createResCapture } from '../../../src/handlers/capture';

export async function GET(request: Request) {
  try {
    const db = getDb();
    const capture = createResCapture();
    await handleTelemetry({ url: request.url }, capture.res, {
      pb: db as unknown as Parameters<typeof handleTelemetry>[2]['pb'],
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
