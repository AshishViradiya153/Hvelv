import type { ReactNode } from "react";
import type { Metadata } from "next";

import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(`/organization/${slug}/datarooms/${id}/settings`, {
    slug,
    id,
  });
}

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
