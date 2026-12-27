"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";

import { useOrgIdentity } from "@/features/organization";

import { useImportGrant } from "./useImportGrant";

export function useOpenImportFromS3(organizationSlug: string) {
  const router = useRouter();
  const { organization, can } = useOrgIdentity();
  const grant = useImportGrant(organization?.metadata);
  const [wizardOpen, setWizardOpen] = useState(false);

  const canImport = Boolean(can("admin") && organization);
  const hasGrant = Boolean(grant);

  const openImport = useCallback(() => {
    if (!organization) return;
    if (!grant) {
      router.push(`/organization/${organizationSlug}/settings/storage`);
      return;
    }
    setWizardOpen(true);
  }, [organization, grant, router, organizationSlug]);

  return {
    canImport,
    hasGrant,
    organization,
    openImport,
    wizardOpen,
    setWizardOpen,
  };
}
