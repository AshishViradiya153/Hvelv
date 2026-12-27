import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { OrganizationPage } from "@/features/organization";
import {
  requirePersonalSpaceRoute,
  seedOrgDocumentsPage,
} from "@/features/organization/server";

type SearchParams = { [key: string]: string | string[] | undefined };

interface OrgDocumentsRoutePageProps {
  slug: string;
  searchParams: SearchParams;
  activeFilter: "organization" | "deleted";
  space?: "personal" | undefined;
  personal?: boolean | undefined;
}

/** Shared shell for the org documents routes (library / downloads /
 * deleted / personal variants): personal-space gate, document cache
 * seeds, hydration. Pages differ only in metadata suffix + these props. */
export async function OrgDocumentsRoutePage({
  slug,
  searchParams,
  activeFilter,
  space,
  personal = false,
}: OrgDocumentsRoutePageProps) {
  if (personal) {
    await requirePersonalSpaceRoute(slug);
  }
  const cacheSeeds = await seedOrgDocumentsPage({
    slug,
    activeFilter,
    ...(space ? { space } : {}),
    folderId: null,
    searchParams,
  });

  return (
    <QuerySeedHydration seeds={cacheSeeds}>
      <OrganizationPage />
    </QuerySeedHydration>
  );
}
