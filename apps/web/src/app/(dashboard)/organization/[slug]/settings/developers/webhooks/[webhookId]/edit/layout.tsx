/* @license Enterprise */

import type { ReactNode } from "react";
import type { Metadata } from "next";

import { generateOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; webhookId: string }>;
}): Promise<Metadata> {
  const { slug, webhookId } = await params;
  return generateOrgRouteMetadata(
    `/organization/${slug}/settings/developers/webhooks/${webhookId}/edit`,
    { slug, id: webhookId },
  );
}

export default function EditDevelopersWebhookLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
