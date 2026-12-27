export interface ListPageParams {
  page?: number | string | undefined;
  perPage?: number | string | undefined;
  sort?: string | undefined;
}

/** Canonical page/perPage/sort order shared by SSR seeds and list hooks. */
export function appendListParams(
  params: URLSearchParams,
  { page, perPage, sort }: ListPageParams,
): void {
  if (page !== undefined) params.set("page", String(page));
  if (perPage !== undefined) params.set("perPage", String(perPage));
  if (sort) params.set("sort", sort);
}
