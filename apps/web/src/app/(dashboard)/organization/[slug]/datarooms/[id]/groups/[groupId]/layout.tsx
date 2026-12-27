import type { ReactNode } from "react";
import type { Metadata } from "next";

import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string; groupId: string }>;
}): Promise<Metadata> {
  const { slug, id, groupId } = await params;
  return routeMetadata(
    `/organization/${slug}/datarooms/${id}/groups/${groupId}`,
    { slug, id, groupId },
  );
}

export default function GroupDetailLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
