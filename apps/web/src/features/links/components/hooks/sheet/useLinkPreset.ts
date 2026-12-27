"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { clampLinkFeatures } from "@/features/billing";
import { useAsyncGeneration } from "@/features/links/components/hooks/useAsyncGeneration";
import {
  applyLinkFormValues,
  buildDefaultValues,
  preserveTypedLinkName,
  type LinkValues,
} from "@/features/links/components/types/CreateLinkSheet.defaults";
import { storedLinkSettingsValues } from "@/features/links/components/utils/storedLinkSettings";
import { pickDefaultBrandKitId } from "@/features/viewer";
import { getLinkPreset } from "@/lib/actions/linkPreset";

type LinkContext = ReturnType<
  typeof import("@/features/links/shared/core/linkCreateContext").getLinkCreateContext
>;
type ClampOptions = Parameters<typeof clampLinkFeatures>[2];
type BrandKits = Parameters<typeof pickDefaultBrandKitId>[0];

type UseLinkPresetArgs = {
  form: UseFormReturn<LinkValues>;
  organizationId: string;
  asyncGeneration: ReturnType<typeof useAsyncGeneration>;
  linkContext: LinkContext;
  isLocked: Parameters<typeof clampLinkFeatures>[1];
  clampOptions: ClampOptions;
  updateInitialValues: () => void;
  setSelectedAgreementId: (id: string | undefined) => void;
  setViewerUpload: (value: boolean) => void;
  collectLocked: boolean;
  brandKits: BrandKits;
  resetBoardSection: () => void;
  documentDownloadOnly: boolean;
  preSelectedGroupId: string | undefined;
  propViewOrientation: LinkValues["viewOrientation"];
  fileRequestMode: boolean;
};

export function useLinkPreset({
  form,
  organizationId,
  asyncGeneration,
  linkContext,
  isLocked,
  clampOptions,
  updateInitialValues,
  setSelectedAgreementId,
  setViewerUpload,
  collectLocked,
  brandKits,
  resetBoardSection,
  documentDownloadOnly,
  preSelectedGroupId,
  propViewOrientation,
  fileRequestMode,
}: UseLinkPresetArgs) {
  const { t } = useLingui();
  const [isLoadingPreset, setIsLoadingPreset] = useState(false);

  const clearStalePreset = useCallback(
    (currentPresetId: string) => {
      if (form.getValues("presetId") === currentPresetId) {
        form.setValue("presetId", "", { shouldDirty: false });
      }
    },
    [form],
  );

  const loadPreset = useCallback(
    async (currentPresetId: string) => {
      const gen = asyncGeneration.next();
      setIsLoadingPreset(true);
      try {
        const result = await getLinkPreset({
          linkPresetId: currentPresetId,
          organizationId,
        });

        if (!asyncGeneration.isCurrent(gen)) return;

        if (result.success && result.data) {
          const preset = result.data;
          const current = form.getValues();
          const merged = clampLinkFeatures(
            {
              ...current,
              name: preserveTypedLinkName(current.name),
              key: current.key,
              domainId: current.domainId,
              groupId: current.groupId,
              tagIds: current.tagIds?.length ? current.tagIds : preset.tagIds,
              viewOrientation: current.viewOrientation,
              presetId: currentPresetId,
              ...storedLinkSettingsValues(preset, linkContext),
              enableEmbed: current.enableEmbed,
              brandKitId:
                preset.brandKitId?.trim() || pickDefaultBrandKitId(brandKits),
            },
            isLocked,
            clampOptions,
          );

          applyLinkFormValues(form, merged);
          setViewerUpload(
            collectLocked ? false : (preset.viewerUploadEnabled ?? false),
          );
          // Presets carry no section attachments: keep the current sections.
          if (preset.agreementId) setSelectedAgreementId(preset.agreementId);
          updateInitialValues();
        } else {
          clearStalePreset(currentPresetId);
          toast.error(t`Failed to load preset`);
        }
      } catch {
        clearStalePreset(currentPresetId);
        toast.error(t`Failed to load preset`);
      } finally {
        setIsLoadingPreset((loading) =>
          asyncGeneration.isCurrent(gen) ? false : loading,
        );
      }
    },
    [
      form,
      clearStalePreset,
      linkContext,
      isLocked,
      clampOptions,
      updateInitialValues,
      setSelectedAgreementId,
      setViewerUpload,
      collectLocked,
      asyncGeneration,
      organizationId,
      brandKits,
      t,
    ],
  );

  const handlePresetChange = useCallback(
    (nextPresetId: string | undefined) => {
      form.setValue("presetId", nextPresetId || "", { shouldDirty: true });
      if (nextPresetId) {
        void loadPreset(nextPresetId);
        return;
      }
      const current = form.getValues();
      const defaults = buildDefaultValues(
        documentDownloadOnly,
        preSelectedGroupId,
        propViewOrientation,
        fileRequestMode,
      );
      const merged = clampLinkFeatures(
        {
          ...defaults,
          name: preserveTypedLinkName(current.name),
          description: current.description ?? "",
          key: current.key,
          domainId: current.domainId,
          groupId: current.groupId,
          tagIds: current.tagIds || [],
          viewOrientation: current.viewOrientation,
          presetId: "",
          brandKitId: pickDefaultBrandKitId(brandKits),
        },
        isLocked,
        clampOptions,
      );
      applyLinkFormValues(form, merged);
      setViewerUpload(false);
      resetBoardSection();
      setSelectedAgreementId(undefined);
      updateInitialValues();
    },
    [
      form,
      loadPreset,
      documentDownloadOnly,
      preSelectedGroupId,
      propViewOrientation,
      fileRequestMode,
      isLocked,
      clampOptions,
      updateInitialValues,
      brandKits,
      resetBoardSection,
      setSelectedAgreementId,
      setViewerUpload,
    ],
  );

  return {
    isLoadingPreset,
    setIsLoadingPreset,
    loadPreset,
    handlePresetChange,
  };
}
