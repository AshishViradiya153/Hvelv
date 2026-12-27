/** Hrefs carry only identity params, so comparison is normalized-href equality. */

function normalizePath(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

function normalizeHref(href: string): string {
  const url = new URL(href, "http://localhost");
  const path = normalizePath(url.pathname);
  const dataroomId = url.searchParams.get("dataroomId")?.trim();
  return dataroomId
    ? `${path}?dataroomId=${encodeURIComponent(dataroomId)}`
    : path;
}

export function isSameTabLocation(
  href: string,
  pathname: string,
  search: string,
): boolean {
  if (normalizeHref(href) === normalizePath(pathname)) return true;

  const target = new URL(href, "http://localhost");
  const dataroomId = target.searchParams.get("dataroomId")?.trim();
  if (!dataroomId) return false;

  // A room-scoped tab is the same location as its unscoped path plus ?dataroomId.
  return (
    normalizePath(pathname) === normalizePath(target.pathname) &&
    new URLSearchParams(search).get("dataroomId")?.trim() === dataroomId
  );
}
