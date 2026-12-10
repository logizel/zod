// Pure merge/count helpers for the Machine Glass feed — port of the vanilla
// `loadEvents` false-branch merge and `prependLive` logic in
// `apps/web/public/glass.html`. Dedupe is by `id` with the incoming (latest)
// copy winning, rows stay newest-first by `created`, and the result is sliced
// to `cap` (pass `Number.POSITIVE_INFINITY` for paged loads, which keep every
// loaded row; live prepends cap at 300).

import type { MachineEventDto } from '@/handlers/machine';

export function mergeEvents(
  existing: MachineEventDto[],
  incoming: MachineEventDto[],
  cap: number,
): MachineEventDto[] {
  const byId = new Map<string, MachineEventDto>();
  for (const event of existing) byId.set(event.id, event);
  for (const event of incoming) byId.set(event.id, event);
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.created) - Date.parse(a.created))
    .slice(0, Math.max(0, cap));
}

/** Count distinct incoming ids not already in `currentIds` (pause accounting). */
export function countNewWhilePaused(
  currentIds: Set<string>,
  incoming: MachineEventDto[],
): number {
  const seen = new Set<string>();
  let count = 0;
  for (const event of incoming) {
    if (currentIds.has(event.id) || seen.has(event.id)) continue;
    seen.add(event.id);
    count += 1;
  }
  return count;
}
