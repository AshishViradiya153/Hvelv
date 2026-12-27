import "server-only";

import type { Metadata } from "next";

import { PRODUCT_META } from "@hvelv/shared/lib/brand";

import {
  LinkViewEntry,
  loadViewLinkData,
  viewMetadataFromLink,
} from "@/features/viewer/server";

interface PageProps {
  params: Promise<{ linkId: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const { linkId } = params;
  const data = await loadViewLinkData(linkId);

  const baseUrl = (
    process.env["NEXT_PUBLIC_APP_URL"] || PRODUCT_META.url
  ).replace(/\/+$/, "");
  return viewMetadataFromLink(
    data,
    `${baseUrl}/view/${encodeURIComponent(linkId)}`,
  );
}

export default async function ViewPage(props: PageProps) {
  const params = await props.params;
  const searchParams = await props.searchParams;

  const data = await loadViewLinkData(params.linkId);

  return <LinkViewEntry data={data} searchParams={searchParams} />;
}
