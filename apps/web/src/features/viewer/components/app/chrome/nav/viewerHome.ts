function onCustomDomainHost(domain: string): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.replace(/^www\./i, "").toLowerCase();
  return host === domain.replace(/^www\./i, "").toLowerCase();
}

function domainPath(domain: string, key: string): string {
  if (onCustomDomainHost(domain)) {
    return `/${encodeURIComponent(key)}`;
  }
  return `/${encodeURIComponent(domain)}/${encodeURIComponent(key)}`;
}

export function viewerHomeUrl(
  linkId: string,
  domain?: string | null,
  domainKey?: string | null,
  isPreview = false,
): string {
  const url =
    domain && domainKey ? domainPath(domain, domainKey) : `/view/${linkId}`;
  return isPreview ? `${url}?preview=1` : url;
}

export function viewerDocumentUrl(
  linkId: string,
  documentId: string,
  options?: {
    domain?: string | null | undefined;
    domainKey?: string | null | undefined;
    isPreview?: boolean | undefined;
    previewToken?: string | null | undefined;
  },
): string {
  const { domain, domainKey, isPreview, previewToken } = options ?? {};

  const base =
    domain && domainKey
      ? `${domainPath(domain, domainKey)}/document/${documentId}`
      : `/view/${linkId}/document/${documentId}`;

  const params = new URLSearchParams();
  if (isPreview) params.set("preview", "1");
  if (isPreview && previewToken) params.set("previewToken", previewToken);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}
