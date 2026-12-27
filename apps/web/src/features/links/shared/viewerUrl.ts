type ViewerLinkParts = {
  id: string;
  key: string | null;
  domainSlug?: string | null | undefined;
};

function encodeKey(key: string): string {
  return encodeURIComponent(key);
}

export function buildViewerLinkUrl(
  link: ViewerLinkParts,
  baseUrl: string,
): string {
  if (link.domainSlug && link.key) {
    return `https://${link.domainSlug}/${encodeKey(link.key)}`;
  }
  const base = baseUrl.replace(/\/$/, "");
  if (link.key) {
    return `${base}/view/${encodeKey(link.key)}`;
  }
  return `${base}/view/${link.id}`;
}

/** Embeddable viewer URL: custom domains at /embed/:key, app domain at /view/:key/embed. */
export function buildEmbedLinkUrl(
  link: ViewerLinkParts,
  baseUrl: string,
): string {
  const base = baseUrl.replace(/\/$/, "");
  if (link.domainSlug && link.key) {
    return `https://${link.domainSlug}/embed/${encodeKey(link.key)}`;
  }
  if (link.key) {
    return `${base}/view/${encodeKey(link.key)}/embed`;
  }
  return `${base}/view/${link.id}/embed`;
}

export function buildLinkPreviewUrl(
  linkId: string,
  token: string,
  baseUrl: string,
): string {
  const base = baseUrl.replace(/\/$/, "");
  return `${base}/api/view/${encodeURIComponent(linkId)}/preview-exchange?token=${encodeURIComponent(token)}`;
}
