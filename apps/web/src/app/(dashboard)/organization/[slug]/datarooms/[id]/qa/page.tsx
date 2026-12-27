/* @license Enterprise */
import type { Metadata } from "next";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { QAPageClient } from "@/features/datarooms";
import { seedDataroomQuestionsPage } from "@/features/organization/server";
import { routeMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}): Promise<Metadata> {
  const { slug, id } = await params;
  return routeMetadata(`/organization/${slug}/datarooms/${id}/qa`, {
    slug,
    id,
  });
}

export default async function QAPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);

  const cacheSeeds = await seedDataroomQuestionsPage({
    slug,
    dataroomId: id,
    searchParams: sp,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <QAPageClient />
    </QuerySeedHydration>
  );
}
