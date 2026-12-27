"use client";

import { useAgreementsPicker } from "@/features/content";
import { useTags } from "@/features/tags";

import useLinkPresets from "./useLinkPresets";

interface LinkPickerOptions {
  includeTags?: boolean | undefined;
  organizationId?: string | undefined;
}

export function useLinkPicker(
  organizationSlug: string,
  enabled: boolean,
  { includeTags = true, organizationId }: LinkPickerOptions = {},
) {
  const { linkPresets, isPending: presetsIsPending } = useLinkPresets({
    organizationSlug,
    organizationId,
    enabled,
  });

  const { agreements, isPending: agreementsIsPending } = useAgreementsPicker(
    organizationSlug,
    enabled,
    organizationId,
  );

  const { tags, isPending: tagsIsPending } = useTags({
    organizationSlug,
    organizationId,
    enabled: enabled && includeTags,
  });

  const isPending =
    presetsIsPending || agreementsIsPending || (includeTags && tagsIsPending);

  return { linkPresets, agreements, tags, isPending };
}
