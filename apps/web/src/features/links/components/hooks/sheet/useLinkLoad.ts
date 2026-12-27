"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import { asLinkId, asOrganizationId } from "@hvelv/shared/lib/ids";

import { clampLinkFeatures } from "@/features/billing";
import { useCollectManage } from "@/features/links/components/hooks/useCollectManage";
import { useFileRequestDestination } from "@/features/links/components/hooks/useFileRequestDestination";
import { useLinkSectionAttachment } from "@/features/links/components/hooks/useLinkSections";
import { useRoomUploadFolder } from "@/features/links/components/hooks/useRoomFolders";
import {
  buildDefaultValues,
  type CreateLinkSheetProps,
  type LinkValues,
} from "@/features/links/components/types/CreateLinkSheet.defaults";
import { storedLinkSettingsValues } from "@/features/links/components/utils/storedLinkSettings";
import { getLinkCreateContext } from "@/features/links/shared/core/linkCreateContext.ts";
import { getLink } from "@/lib/actions/link";
import { LINK_TYPE } from "@/lib/constants/linkTypes";

type AudienceType = "GENERAL" | "GROUP" | "TEAM";

type UseLinkLoadArgs = {
  organizationId: string;
  mode: CreateLinkSheetProps["mode"];
  initiallyLoading: boolean;
  asyncGeneration: {
    next: () => number;
    isCurrent: (generation: number) => boolean;
  };
  form: UseFormReturn<LinkValues>;
  documentDownloadOnly: boolean;
  preSelectedGroupId: string | undefined;
  propViewOrientation: LinkValues["viewOrientation"];
  fileRequestMode: boolean;
  linkContext: ReturnType<typeof getLinkCreateContext>;
  isLocked: Parameters<typeof clampLinkFeatures>[1];
  clampOptions: Parameters<typeof clampLinkFeatures>[2];
  setSelectedAgreementId: Dispatch<SetStateAction<string | undefined>>;
  setAudienceType: Dispatch<SetStateAction<AudienceType>>;
  fileRequestDestination: ReturnType<typeof useFileRequestDestination>;
  setFileRequestFolderUpload: Dispatch<SetStateAction<boolean>>;
  managedUploadsLocked: boolean;
  fileRequestManage: ReturnType<typeof useCollectManage>;
  dataRoomId: string | undefined;
  collectLocked: boolean;
  setViewerUpload: Dispatch<SetStateAction<boolean>>;
  resetBoardSection: () => void;
  hydrateBoardSection: ReturnType<typeof useLinkSectionAttachment>["hydrate"];
  hydrateViewerUploadFolder: ReturnType<typeof useRoomUploadFolder>["hydrate"];
  setLinkEditFieldsMountKey: Dispatch<SetStateAction<number>>;
  updateInitialValues: () => void;
};

export function useLinkLoad({
  organizationId,
  mode,
  initiallyLoading,
  asyncGeneration,
  form,
  documentDownloadOnly,
  preSelectedGroupId,
  propViewOrientation,
  fileRequestMode,
  linkContext,
  isLocked,
  clampOptions,
  setSelectedAgreementId,
  setAudienceType,
  fileRequestDestination,
  setFileRequestFolderUpload,
  managedUploadsLocked,
  fileRequestManage,
  dataRoomId,
  collectLocked,
  setViewerUpload,
  resetBoardSection,
  hydrateBoardSection,
  hydrateViewerUploadFolder,
  setLinkEditFieldsMountKey,
  updateInitialValues,
}: UseLinkLoadArgs) {
  const { t } = useLingui();
  const [isLinkDetailLoading, setIsLinkDetailLoading] = useState(
    () => initiallyLoading,
  );

  async function loadLink(currentLinkId: string) {
    if (!organizationId) return;
    const gen = asyncGeneration.next();
    setIsLinkDetailLoading(true);
    setSelectedAgreementId(undefined);
    form.reset(
      buildDefaultValues(
        documentDownloadOnly,
        preSelectedGroupId,
        propViewOrientation,
        fileRequestMode,
      ),
    );
    try {
      const result = await getLink({
        linkId: asLinkId(currentLinkId),
        organizationId: asOrganizationId(organizationId),
      });

      if (!asyncGeneration.isCurrent(gen)) return;

      if (result.success && result.data) {
        const link = result.data;
        const linkName = link.name || "";
        form.reset(
          clampLinkFeatures(
            {
              name:
                mode === "duplicate" && linkName
                  ? t`${linkName} (copy)`
                  : linkName,
              description: link.description || "",
              presetId: "",
              tagIds: link.tagIds,
              ...storedLinkSettingsValues(link, linkContext),
              groupId: link.groupId || undefined,
              domainId: link.domainId || undefined,
              key: link.key || undefined,
              brandKitId: link.brandKitId || "",
              viewOrientation: propViewOrientation ?? "HORIZONTAL",
            },
            isLocked,
            clampOptions,
          ),
        );

        if (link.agreementId) setSelectedAgreementId(link.agreementId);

        const derivedAudienceType: AudienceType =
          link.groupId || link.audienceType === "GROUP"
            ? "GROUP"
            : link.audienceType === "TEAM"
              ? "TEAM"
              : "GENERAL";
        setAudienceType(derivedAudienceType);

        if (link.linkType === LINK_TYPE.FILE_REQUEST_LINK) {
          fileRequestDestination.hydrateFromLink({
            dataRoomId: link.dataRoomId,
            fileRequestNodeId: link.fileRequestNodeId,
            fileRequestDataRoomNodeId: link.fileRequestDataRoomNodeId,
          });
          setFileRequestFolderUpload(link.viewerFolderUploadEnabled);
          if (managedUploadsLocked) {
            fileRequestManage.reset();
          } else {
            fileRequestManage.hydrate(link.viewerManagePermissions);
          }
        }

        if (
          link.linkType === LINK_TYPE.DATAROOM_LINK &&
          link.dataRoomId &&
          dataRoomId &&
          link.dataRoomId === dataRoomId
        ) {
          setViewerUpload(collectLocked ? false : link.viewerUploadEnabled);
          if (mode === "duplicate") {
            resetBoardSection();
          } else {
            hydrateBoardSection(link.boardSectionIds);
          }
          hydrateViewerUploadFolder(link.fileRequestDataRoomNodeId);
          setFileRequestFolderUpload(link.viewerFolderUploadEnabled);
          if (managedUploadsLocked) {
            fileRequestManage.reset();
          } else {
            fileRequestManage.hydrate(link.viewerManagePermissions);
          }
        }

        setLinkEditFieldsMountKey((key) => key + 1);
        updateInitialValues();
      } else {
        toast.error(t`Failed to load link`);
      }
    } catch {
      toast.error(t`Failed to load link`);
    } finally {
      setIsLinkDetailLoading((loading) =>
        asyncGeneration.isCurrent(gen) ? false : loading,
      );
    }
  }

  return { isLinkDetailLoading, setIsLinkDetailLoading, loadLink };
}
