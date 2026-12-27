/** Keep the query across tabs; reset page so no out-of-range page carries over. */
export function withTabHref(
  basePath: string,
  search: string,
  tab: string,
  options?: { resetPage?: boolean | undefined },
): string {
  const params = new URLSearchParams(search);
  params.set("tab", tab);
  if (options?.resetPage) params.set("page", "1");
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}
