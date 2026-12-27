"use client";

import { notFound } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import {
  useAgreementsPicker,
  useAgreementsWithIncluded,
} from "@/features/content";
import useLinkPreset from "@/features/links/hooks/useLinkPreset";
import { useOrg } from "@/features/organization";

import { CreateLinkPresetForm } from "./CreateLinkPresetForm";
import { LinkPresetEndpointShell } from "./LinkPresetEndpointShell";

export function EditLinkPresetClient({
  organizationSlug,
  linkPresetId,
}: {
  organizationSlug: string;
  linkPresetId: string;
}) {
  const { t } = useLingui();
  const { organizationId } = useOrg();

  const { linkPreset, isPending: linkPresetIsPending } = useLinkPreset({
    organizationSlug,
    organizationId,
    linkPresetId,
  });

  const selectedAgreementId = linkPreset?.agreementId;
  const { agreements: pickerAgreements, isPending: pickerIsPending } =
    useAgreementsPicker(organizationSlug, !linkPresetIsPending, organizationId);

  const { agreements, isPendingIncluded } = useAgreementsWithIncluded({
    organizationSlug,
    organizationId,
    baseAgreements: pickerAgreements,
    includeAgreementIds: selectedAgreementId
      ? [selectedAgreementId]
      : undefined,
    enabled: !linkPresetIsPending,
  });

  const agreementsLoading = pickerIsPending || isPendingIncluded;

  if (!linkPresetIsPending && !linkPreset) {
    notFound();
  }

  const isBootstrapping = linkPresetIsPending || agreementsLoading;

  return (
    <LinkPresetEndpointShell
      title={t`Edit Link Preset`}
      subtitle={t`Update your link preset settings`}
    >
      <CreateLinkPresetForm
        organizationSlug={organizationSlug}
        linkPreset={linkPreset}
        mode="edit"
        agreements={agreements}
        isLoading={isBootstrapping || !linkPreset}
      />
    </LinkPresetEndpointShell>
  );
}
