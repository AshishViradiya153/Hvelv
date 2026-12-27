/* @license Enterprise */
import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { TasksPageClient } from "@/features/datarooms";
import { seedDataroomTasksPage } from "@/features/organization/server";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(`/organization/${slug}/datarooms/${id}/tasks`, {
    slug,
    id,
  });
}

export default async function TasksPage({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;

  const cacheSeeds = await seedDataroomTasksPage({ slug, dataroomId: id });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <TasksPageClient />
    </QuerySeedHydration>
  );
}
