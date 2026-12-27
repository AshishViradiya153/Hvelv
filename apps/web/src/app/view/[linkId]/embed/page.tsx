import "server-only";

import type { Metadata } from "next";
import { headers } from "next/headers";

import { PRODUCT_META } from "@hvelv/shared/lib/brand";

import {
  LinkViewEntry,
  loadEmbedLinkData,
  viewMetadataFromLink,
} from "@/features/viewer/server";
import { shouldResolveByDomain, trustedEmbedHost } from "@/lib/utils/embedHost";
import { constructMetadata } from "@/lib/utils/misc/metadata";

interface PageProps {
  params: Promise<{ linkId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

function genericEmbedMetadata(baseUrl: string, embedPath: string): Metadata {
  return {
    ...constructMetadata({
      url: `${baseUrl}${embedPath}`,
    }),
    robots: { index: false, follow: false },
  };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const { linkId } = params;
  const data = await loadEmbedLinkData(linkId);

  const baseUrl = (
    process.env["NEXT_PUBLIC_APP_URL"] || PRODUCT_META.url
  ).replace(/\/+$/, "");
  const embedPath = `/view/${encodeURIComponent(linkId)}/embed`;

  // Missing links and links whose owner never enabled embedding get the
  // generic product card: custom meta must not leak for a refused embed.
  if (!data.link?.enableEmbed) {
    return genericEmbedMetadata(baseUrl, embedPath);
  }

  // Canonical og:url stays on the request host: app-host embeds canonicalize
  // to /view/:id/embed, custom-domain embeds to {domain}/embed/:key.
  const host = trustedEmbedHost(await headers());
  let appHost: string | null = null;
  try {
    appHost = new URL(baseUrl).hostname.toLowerCase();
  } catch {
    // Malformed app URL env: no host resolves by domain (safe fallback).
  }
  const canonical = shouldResolveByDomain(host, appHost, linkId)
    ? `https://${host}/embed/${encodeURIComponent(linkId)}`
    : `${baseUrl}${embedPath}`;

  return viewMetadataFromLink(data, canonical);
}

export default async function ViewEmbedPage(props: PageProps) {
  const params = await props.params;
  const searchParams = await props.searchParams;

  const data = await loadEmbedLinkData(params.linkId);

  return <LinkViewEntry data={data} searchParams={searchParams} embed />;
}
