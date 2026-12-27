"use client";

import { useEffect, useRef } from "react";
import { useParams } from "next/navigation";

import { useActiveOrganizationId } from "@/features/auth";
import { useOrg } from "@/features/organization/components/OrgProvider";
import { useSwitchOrg } from "@/features/organization/hooks/org/switcher/useSwitchOrg";

const inflightByOrganizationId = new Map<string, Promise<unknown>>();

export function OrganizationSyncProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams();
  const slug = typeof params["slug"] === "string" ? params["slug"] : "";
  const { organization, isPending } = useOrg();
  const organizationId = organization?.id;
  const orgSlug = organization?.slug;
  const { data: activeId, isLoading: sessionLoading } =
    useActiveOrganizationId();
  const { switchOrg } = useSwitchOrg();

  const synced = useRef(false);
  const lastSlug = useRef(slug);

  useEffect(() => {
    let cancelled = false;

    if (lastSlug.current !== slug) {
      lastSlug.current = slug;
      synced.current = false;
    }

    if (isPending || sessionLoading) return;
    if (!organization || !organizationId || !orgSlug) return;
    if (orgSlug !== slug) return;

    if (activeId === organizationId) {
      synced.current = true;
      return;
    }

    if (synced.current) return;

    let pending = inflightByOrganizationId.get(organizationId);
    if (!pending) {
      pending = switchOrg(organizationId, orgSlug, false).finally(() => {
        inflightByOrganizationId.delete(organizationId);
      });
      inflightByOrganizationId.set(organizationId, pending);
    }

    void pending
      .then(() => {
        if (!cancelled && lastSlug.current === slug) synced.current = true;
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [
    organizationId,
    orgSlug,
    organization,
    isPending,
    sessionLoading,
    activeId,
    slug,
    switchOrg,
  ]);

  return <>{children}</>;
}
