/** Kept out of the client hook so SSR does not pull the client graph into the server. */

export const LINKS_TABLE_PAGE_KEY = "linksPage";
export const LINKS_TABLE_PER_PAGE_KEY = "linksPerPage";
export const LINKS_PER_PAGE = 10;

/** Default sort is omitted in URLs by both client and SSR seed. */
export const LINKS_DEFAULT_SORT = [{ id: "updatedAt", desc: true }];
