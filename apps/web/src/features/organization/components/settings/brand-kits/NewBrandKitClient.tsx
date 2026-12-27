"use client";

import { useLingui } from "@lingui/react/macro";

import { BrandKitEndpointShell } from "./BrandKitEndpointShell";
import { BrandKitForm } from "./BrandKitForm";

export function NewBrandKitClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useLingui();

  return (
    <BrandKitEndpointShell
      organizationSlug={organizationSlug}
      title={t`Create Brand Kit`}
      navSection="create"
    >
      {(showPreview) => (
        <BrandKitForm
          organizationSlug={organizationSlug}
          mode="create"
          showPreview={showPreview}
        />
      )}
    </BrandKitEndpointShell>
  );
}
