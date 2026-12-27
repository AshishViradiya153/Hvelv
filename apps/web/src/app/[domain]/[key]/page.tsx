import "server-only";

import type { Metadata } from "next";

import { normalizeDomain } from "@hvelv/shared/lib/domain";

import { ViewerNotFound } from "@/features/viewer";
import {
  LinkViewEntry,
  loadViewLinkDataByDomainKey,
  viewMetadataFromLink,
} from "@/features/viewer/server";
import { decodeKey, isRegistrableDomain } from "@/lib/utils/customDomainUtils";

interface PageProps {
  params: Promise<{ domain: string; key: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const { domain, key } = params;

  const normalizedDomain = normalizeDomain(domain);
  const decodedKey = decodeKey(key);
  const data = await loadViewLinkDataByDomainKey(normalizedDomain, decodedKey);

  const protocol = process.env.NODE_ENV === "production" ? "https" : "http";
  const baseUrl = `${protocol}://${normalizedDomain}`;
  return viewMetadataFromLink(
    data,
    `${baseUrl}/${encodeURIComponent(decodedKey)}`,
  );
}

export default async function CustomDomainViewPage(props: PageProps) {
  const params = await props.params;
  const searchParams = await props.searchParams;

  const normalizedDomain = normalizeDomain(params.domain);
  const decodedKey = decodeKey(params.key);

  if (!isRegistrableDomain(normalizedDomain)) {
    return <ViewerNotFound />;
  }

  if (decodedKey.length > 255 || !decodedKey.trim()) {
    return <ViewerNotFound />;
  }

  const data = await loadViewLinkDataByDomainKey(normalizedDomain, decodedKey);

  return <LinkViewEntry data={data} searchParams={searchParams} />;
}
