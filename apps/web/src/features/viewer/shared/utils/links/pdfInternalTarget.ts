const DS_PAGE_PREFIX = "#ds-page-";

function toPageNumber(value: string): number | null {
  const page = Number.parseInt(value.trim(), 10);
  return Number.isInteger(page) && page > 0 ? page : null;
}

export function getPdfTargetPageNumber(href: string): number | null {
  if (!href) return null;

  if (href.startsWith(DS_PAGE_PREFIX)) {
    return toPageNumber(href.slice(DS_PAGE_PREFIX.length));
  }

  if (!href.startsWith("#")) return null;
  const fragment = href.slice(1);
  if (!fragment) return null;

  const direct = toPageNumber(fragment);
  if (direct) return direct;

  const params = new URLSearchParams(fragment);
  for (const [key, value] of params) {
    if (key.toLowerCase() === "page") return toPageNumber(value);
  }
  return null;
}
