import type { MachineEventDto } from '@/handlers/machine';

export type InsightData = {
  key: 'activity' | 'baton' | 'errors';
  title: string;
  value: number;
  sub: string;
  buckets: number[];
};

const IST_OFFSET_MS = 19_800_000; // +05:30, no DST
const HOUR_MS = 3_600_000;
const BUCKET_COUNT = 24;

/**
 * Derives the 3 insight series (activity / baton / errors) from machine
 * events as 24 IST-aligned hourly buckets. Bucket 0 is the oldest and
 * bucket 23 is the current IST hour; events outside the window or in the
 * future are ignored, as are events with an unparseable `created`.
 */
export function deriveInsights(
  events: readonly MachineEventDto[],
  nowMs: number,
): InsightData[] {
  const istNow = nowMs + IST_OFFSET_MS;
  const currentStart = Math.floor(istNow / HOUR_MS) * HOUR_MS;
  const windowStart = currentStart - (BUCKET_COUNT - 1) * HOUR_MS;

  const activity: number[] = new Array(BUCKET_COUNT).fill(0);
  const baton: number[] = new Array(BUCKET_COUNT).fill(0);
  const errors: number[] = new Array(BUCKET_COUNT).fill(0);

  for (const event of events) {
    const ts = Date.parse(event.created);
    if (!Number.isFinite(ts) || ts > nowMs) continue;

    const shifted = ts + IST_OFFSET_MS;
    if (shifted < windowStart) continue;

    const index = Math.floor((shifted - windowStart) / HOUR_MS);
    if (index < 0 || index >= BUCKET_COUNT) continue;

    activity[index] += 1;
    if (event.baton_to) baton[index] += 1;
    if (event.status === 'error') errors[index] += 1;
  }

  const total = (buckets: number[]): number => buckets.reduce((sum, n) => sum + n, 0);
  const activityValue = total(activity);
  const batonValue = total(baton);
  const errorsValue = total(errors);

  return [
    {
      key: 'activity',
      title: 'Machine activity',
      value: activityValue,
      sub:
        activityValue === 1
          ? '1 machine event in the last 24h'
          : `${activityValue} machine events in the last 24h`,
      buckets: activity,
    },
    {
      key: 'baton',
      title: 'Baton passes',
      value: batonValue,
      sub:
        batonValue === 1
          ? '1 baton pass in the last 24h'
          : `${batonValue} baton passes in the last 24h`,
      buckets: baton,
    },
    {
      key: 'errors',
      title: 'Errors',
      value: errorsValue,
      sub:
        errorsValue === 1
          ? '1 error in the last 24h'
          : `${errorsValue} errors in the last 24h`,
      buckets: errors,
    },
  ];
}
