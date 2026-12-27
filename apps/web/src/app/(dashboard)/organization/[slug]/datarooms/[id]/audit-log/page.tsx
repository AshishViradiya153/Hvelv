/* @license Enterprise */

import type { Metadata } from "next";

import { AuditLogRouteClient } from "@/features/datarooms";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(`/organization/${slug}/datarooms/${id}/audit-log`, {
    slug,
    id,
  });
}

export default async function AuditLog({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const urlParams = await searchParams;
  const tab = urlParams["tab"];
  const defaultTab =
    tab === "all" || (Array.isArray(tab) && tab.includes("all"))
      ? "all"
      : "viewer";

  return <AuditLogRouteClient defaultTab={defaultTab} />;
}
