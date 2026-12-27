import type { Metadata } from "next";

import { AnalyticsRouteClient } from "@/features/datarooms";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(`/organization/${slug}/datarooms/${id}/analytics`, {
    slug,
    id,
  });
}

export default function Analytics() {
  return <AnalyticsRouteClient />;
}
