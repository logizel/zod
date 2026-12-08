// Telemetry endpoint handler (GET /api/telemetry): latest 100 agent_telemetry rows.
import type { ResLike } from './capture';

export interface TelemetryPb {
  collection(name: string): {
    getList(
      page: number,
      perPage: number,
      options?: unknown,
    ): Promise<{ items: Array<Record<string, unknown>> }>;
  };
}

export async function handleTelemetry(
  _req: { url: string | null },
  res: ResLike,
  opts: { pb: TelemetryPb },
): Promise<void> {
  try {
    const page = await opts.pb
      .collection('agent_telemetry')
      .getList(1, 100, { sort: '-updated' });
    const rows = (page.items ?? []).map((r) => ({
      id: r.id,
      created: r.created,
      slot: r.slot,
      provider: r.provider,
      model: r.model,
      step: r.step,
      url: r.url ?? '',
      status: r.status,
      duration_ms: r.duration_ms ?? null,
      detail: r.detail ?? '',
    }));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ts: Date.now(), rows }));
  } catch {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'upstream unavailable' }));
  }
}
