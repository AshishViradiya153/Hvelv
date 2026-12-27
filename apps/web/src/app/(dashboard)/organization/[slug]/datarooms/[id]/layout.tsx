import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { RoomShell } from "@/features/datarooms";
import {
  loadRoomForRequest,
  roomNotFound,
  seedRoomShell,
} from "@/features/organization/server";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  const loaded = await loadRoomForRequest({ slug, id });
  if (roomNotFound(loaded)) {
    notFound();
  }
  return routeMetadata(`/organization/${slug}/datarooms/${id}`, { slug, id });
}

export default async function DataroomLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const loaded = await loadRoomForRequest({ slug, id });
  if (roomNotFound(loaded)) {
    notFound();
  }
  const seeds = await seedRoomShell({ slug, dataroomId: id });

  return (
    <QuerySeedHydration seeds={seeds}>
      <RoomShell organizationSlug={slug} dataroomId={id}>
        {children}
      </RoomShell>
    </QuerySeedHydration>
  );
}
