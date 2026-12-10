/**
 * Pure filter for the ⌘K search palette: case-insensitive substring match
 * over `title` + `description`, with the query trimmed first. An empty (or
 * whitespace-only) query returns every item in its original order.
 */
export function filterPaletteItems<T extends { title: string; description?: string }>(
  items: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...items];
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(needle) ||
      (item.description?.toLowerCase().includes(needle) ?? false),
  );
}
