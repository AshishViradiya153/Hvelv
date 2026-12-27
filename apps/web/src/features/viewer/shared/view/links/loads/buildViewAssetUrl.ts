import { getAppUrl } from "@/lib/env/envAccessors";

export function viewBaseUrl(): string {
  return getAppUrl();
}

export function buildViewAssetUrl(params: {
  baseUrl: string;
  pathname: string;
  documentId?: string | null | undefined;
}): string {
  const url = new URL(params.pathname, params.baseUrl);

  if (params.documentId) {
    url.searchParams.set("documentId", params.documentId);
  }

  return url.toString();
}

export function buildViewPreviewUrl(
  params: Omit<Parameters<typeof buildViewAssetUrl>[0], "pathname"> & {
    linkId: string;
  },
): string {
  const { linkId, ...rest } = params;
  return buildViewAssetUrl({
    ...rest,
    pathname: `/api/view/${linkId}/preview`,
  });
}

export function buildViewPageUrl(params: {
  baseUrl: string;
  linkId: string;
  pageNumber: number;
  documentId?: string | null | undefined;
}): string {
  return buildViewAssetUrl({
    baseUrl: params.baseUrl,
    pathname: `/api/view/${params.linkId}/page/${params.pageNumber}`,
    documentId: params.documentId,
  });
}

export function buildViewAgreementPageUrl(params: {
  baseUrl: string;
  linkId: string;
  pageNumber: number;
}): string {
  return buildViewAssetUrl({
    baseUrl: params.baseUrl,
    pathname: `/api/view/${params.linkId}/agreement/page/${params.pageNumber}`,
  });
}

export function buildViewMediaStreamUrl(params: {
  baseUrl: string;
  linkId: string;
  documentId?: string | null | undefined;
}): string {
  return buildViewAssetUrl({
    baseUrl: params.baseUrl,
    pathname: `/api/view/${params.linkId}/media`,
    documentId: params.documentId,
  });
}
