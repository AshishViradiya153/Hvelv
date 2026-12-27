import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { orgQueryKey } from "@hvelv/shared/lib/orgSlugResolution";

import { QuerySeedHydration } from "@/components/providers/QuerySeedHydration";
import { safeInviteFlag } from "@/features/auth";
import { requireSession } from "@/features/auth/server";
import { isBillingPath } from "@/features/billing";
import { isOrgAccessDenied } from "@/features/billing/server";
import { OrgLayoutClient } from "@/features/organization";
import {
  resolveWrongOrgSlugRedirect,
  seedOrgLayout,
  seedRoomsList,
} from "@/features/organization/server";
import { makeOrgRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";
import { resolvePendingInvitePath } from "@/lib/proxy/inviteRedirect";
import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

export const generateMetadata = makeOrgRouteMetadata("");

export default async function OrganizationSlugLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!slug) return null;

  const [seed, roomsSeed] = await Promise.all([
    seedOrgLayout(slug),
    seedRoomsList({ slug, isArchived: false }),
  ]);
  if (!seed.hasSession) {
    await requireSession();
  }

  if (seed.hasSession) {
    // x-pathname comes from the proxy. Without it we can't tell which page
    // this is; guessing the org root would self-redirect billing forever.
    const pathnameWithSearch = (await headers()).get("x-pathname");
    if (pathnameWithSearch) {
      const query = pathnameWithSearch.split("?")[1];
      const isInvite = query
        ? safeInviteFlag(new URLSearchParams(query).get("invite"))
        : false;

      if (!seed.organization && !isInvite && seed.userEmail) {
        const forSlug = await resolvePendingInvitePath(seed.userEmail, slug);
        if (forSlug === `/organization/${slug}?invite=1`) {
          redirect(forSlug);
        }
        if (seed.organizations.length === 0) {
          const anyInvite = await resolvePendingInvitePath(seed.userEmail);
          if (anyInvite) redirect(anyInvite);
        }
      }

      const redirectTo = resolveWrongOrgSlugRedirect({
        urlSlug: slug,
        organizations: seed.organizations,
        activeOrganizationId: seed.activeOrganizationId,
        pathnameWithSearch,
        isInvite,
        hasAccessibleOrganization: Boolean(seed.organization),
      });
      if (redirectTo) redirect(redirectTo);

      // Server mirror of the client OrgAccessGate: denied orgs never render
      // page payloads; billing/general settings stay reachable to resolve it.
      if (
        seed.organization &&
        !isInvite &&
        !isBillingPath(pathnameWithSearch) &&
        (await isOrgAccessDenied(seed.organization.id))
      ) {
        redirect(orgSettingsUrl(slug, "billing"));
      }
    }
  }

  const client = <OrgLayoutClient slug={slug}>{children}</OrgLayoutClient>;

  if (!seed.hasSession) return client;

  const seeds: Record<string, unknown> = {
    ...(seed.organization ? { [orgQueryKey(slug)]: seed.organization } : {}),
    ...(roomsSeed ?? {}),
  };

  return <QuerySeedHydration seeds={seeds}>{client}</QuerySeedHydration>;
}
