/** "amount=60000&date=2026-11-20": a query string from the parameters that are set (in the order given). */
export function buildQuery(params: Record<string, string | number | undefined>): string {
  return Object.entries(params)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

/** A path with its query string, or the bare path when there is nothing to carry. */
export function withQuery(
  path: string,
  params: Record<string, string | number | undefined>,
): string {
  const q = buildQuery(params);
  return q ? `${path}?${q}` : path;
}

/** A stable text for a query ("amount=60000&date=2026-11-20"), whatever the order of its parameters. */
export function queryKey(query: Record<string, string>): string {
  return buildQuery(Object.fromEntries(Object.entries(query).sort(([a], [b]) => (a < b ? -1 : 1))));
}
