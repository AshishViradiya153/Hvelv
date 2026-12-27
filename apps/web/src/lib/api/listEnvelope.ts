/** Dashboard (session/org admin) page envelope with numbered pages. The v1 API
 * pages by cursor (`@/lib/api/cursorPage`) and never uses this. */

export interface ListEnvelope<T> {
  data: T[];
  total: number;
  page?: number | undefined;
  perPage?: number | undefined;
}

export function listEnvelope<T>(
  data: T[],
  total: number,
  pagination?: { page: number; perPage: number },
): ListEnvelope<T> {
  return {
    data,
    total,
    ...(pagination ?? {}),
  };
}
