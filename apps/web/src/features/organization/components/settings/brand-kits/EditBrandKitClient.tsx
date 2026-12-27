"use client";

import { notFound } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { useOrg } from "@/features/organization/components/OrgProvider";
import useBrandKit from "@/features/organization/hooks/brand/useBrandKit";

import { BrandKitEndpointShell } from "./BrandKitEndpointShell";
import { BrandKitForm } from "./BrandKitForm";

export function EditBrandKitClient({
  organizationSlug,
  brandKitId,
}: {
  organizationSlug: string;
  brandKitId: string;
}) {
  const { t } = useLingui();
  const { organizationId } = useOrg();

  const { brandKit, isPending } = useBrandKit({
    organizationSlug,
    organizationId,
    brandKitId,
  });

  if (!isPending && !brandKit) {
    notFound();
  }

  return (
    <BrandKitEndpointShell
      organizationSlug={organizationSlug}
      title={t`Edit Brand Kit`}
      navSection="manage"
    >
      {(showPreview) => (
        <BrandKitForm
          key={brandKit?.id ?? "pending"}
          organizationSlug={organizationSlug}
          brandKit={brandKit}
          mode="edit"
          showPreview={showPreview}
          isLoading={isPending || !brandKit}
        />
      )}
    </BrandKitEndpointShell>
  );
}
