"use client";

import { useLingui } from "@lingui/react/macro";

import { useAgreementsPicker } from "@/features/content";

import { CreateLinkPresetForm } from "./CreateLinkPresetForm";
import { LinkPresetEndpointShell } from "./LinkPresetEndpointShell";

export function NewLinkPresetClient({
  organizationSlug,
}: {
  organizationSlug: string;
}) {
  const { t } = useLingui();

  const { agreements, isPending } = useAgreementsPicker(organizationSlug);

  return (
    <LinkPresetEndpointShell
      title={t`Create Link Preset`}
      subtitle={t`Create a reusable link preset with your preferred settings`}
    >
      <CreateLinkPresetForm
        organizationSlug={organizationSlug}
        agreements={agreements}
        isLoading={isPending}
      />
    </LinkPresetEndpointShell>
  );
}
