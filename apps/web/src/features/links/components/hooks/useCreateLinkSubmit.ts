"use client";

import {
  useCallback,
  useMemo,
  useRef,
  useTransition,
  type RefObject,
} from "react";
import { useLingui } from "@lingui/react/macro";
import type { UseFormReturn } from "react-hook-form";
import { toast } from "sonner";

import {
  clampLinkFeatures,
  type AdvancedGate,
  type ClampOptions,
} from "@/features/billing";
import { buildCreateLinkParams } from "@/features/links/shared/core/buildCreateLinkParams.ts";
import { buildLinkPreviewUrl } from "@/features/links/shared/viewerUrl.ts";
import {
  createOrUpdateLink as createOrUpdateLinkAction,
  generatePreviewToken,
} from "@/lib/actions/link";
import { LINK_TYPE } from "@/lib/constants/linkTypes";
import { getAppUrl } from "@/lib/env/envAccessors";
import { invalidateOrgLinks } from "@/lib/query/invalidation";
import { createActionKey } from "@/lib/query/mutations";

import type { LinkValues } from "../types/CreateLinkSheet.defaults";
import {
  buildInviteLinkItem,
  reconcileLinkCatalogs,
} from "../utils/CreateLinkSheet.utils";
import type { useFileRequestDestination } from "./useFileRequestDestination";

type LinkSubmitMode = "create" | "edit" | "duplicate";

interface SubmitInput {
  form: UseFormReturn<LinkValues>;
  mode: LinkSubmitMode;
  linkId?: string | undefined;
  documentId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  organizationId: string;
  organizationSlug: string;
  audienceType: "GENERAL" | "GROUP" | "TEAM";
  documentType?: string | null | undefined;
  documentDownloadOnly: boolean;
  fileRequestMode: boolean;
  fileRequestDestination: Pick<
    ReturnType<typeof useFileRequestDestination>,
    "params" | "needsDataRoom" | "dataRoomId"
  >;
  fileRequestFolderUpload: boolean;
  effectiveViewerUpload: boolean;
  viewerUploadFolder: string;
  boardSectionIds: string[];
  syncManagePermissions: () => string[];
  advGate: Pick<AdvancedGate, "isLocked" | "dataReady">;
  clampOptions: ClampOptions;
  domains: Array<{ id: string; slug: string }>;
  onSuccess?: (() => void) | undefined;
  closeSheet: () => void;
  resetInitialValues: () => void;
  setCreatedLinkId: (id: string | null) => void;
  setPendingInvite: (
    link: import("@/features/links/hooks/useLinks").Link | null,
  ) => void;
  setHasPendingPermChanges: (v: boolean) => void;
  setShowPermissionsSidebar: (v: boolean) => void;
}

export function useCreateLinkSubmit(params: SubmitInput) {
  const {
    form,
    mode,
    linkId,
    documentId,
    dataRoomId,
    organizationId,
    organizationSlug,
    audienceType,
    documentType,
    documentDownloadOnly,
    fileRequestMode,
    fileRequestDestination,
    fileRequestFolderUpload,
    effectiveViewerUpload,
    viewerUploadFolder,
    boardSectionIds,
    syncManagePermissions,
    advGate,
    clampOptions,
    domains,
    onSuccess,
    closeSheet,
    resetInitialValues,
    setCreatedLinkId,
    setPendingInvite,
    setHasPendingPermChanges,
    setShowPermissionsSidebar,
  } = params;

  const { t } = useLingui();
  const [isSubmitPending, startSubmitTransition] = useTransition();
  const [isPreviewPending, startPreviewTransition] = useTransition();

  // One key per intent: a retry of the same intent is answered by the server
  // instead of creating a second link.
  const submitKeyRef = useRef<string | null>(null);
  // A preview creates a real link before minting its token; remember it
  // so a token failure retry reuses it instead of creating a duplicate.
  const previewLinkIdRef = useRef<string | null>(null);

  const linkSubmitOptions = useMemo(
    () => ({
      mode,
      linkId: linkId ?? undefined,
      documentId: documentId ?? undefined,
      dataRoomId: dataRoomId ?? undefined,
      organizationId,
      audienceType,
      documentType: documentType ?? undefined,
      documentDownloadOnly,
      fileRequestMode,
      fileRequestTarget: fileRequestDestination.params,
      fileRequestFolderUpload,
      viewerUpload: effectiveViewerUpload,
      viewerUploadFolder,
      ...(fileRequestMode ? {} : { boardSectionIds }),
    }),
    [
      mode,
      linkId,
      documentId,
      dataRoomId,
      organizationId,
      audienceType,
      documentType,
      documentDownloadOnly,
      fileRequestMode,
      fileRequestDestination.params,
      fileRequestFolderUpload,
      effectiveViewerUpload,
      viewerUploadFolder,
      boardSectionIds,
    ],
  );

  const submitLink = useCallback(
    async (values: LinkValues, keyRef: RefObject<string | null>) => {
      keyRef.current ??= createActionKey();
      const result = await createOrUpdateLinkAction({
        ...buildCreateLinkParams({
          values: clampLinkFeatures<LinkValues>(
            { ...values },
            advGate.isLocked,
            clampOptions,
          ),
          ...linkSubmitOptions,
          managePermissions: syncManagePermissions(),
        }),
        idempotencyKey: keyRef.current,
      });
      if (
        !result.success &&
        (result.code === "idempotency_key_reuse" ||
          result.code === "idempotency_key_conflict")
      ) {
        // Same key + different payload: rotate so the next attempt is a
        // fresh intent instead of failing deterministically forever.
        keyRef.current = createActionKey();
      }
      return result;
    },
    [advGate.isLocked, clampOptions, syncManagePermissions, linkSubmitOptions],
  );

  const handleSubmit = useCallback(
    (values: LinkValues) => {
      if (!advGate.dataReady) return;
      if (fileRequestMode && fileRequestDestination.needsDataRoom) {
        toast.error(t`Select a data room`);
        return;
      }
      startSubmitTransition(async () => {
        try {
          const result = await submitLink(values, submitKeyRef);
          if (result.success) {
            submitKeyRef.current = null;
            previewLinkIdRef.current = null;
            const newLinkId = result.data.id;
            if (newLinkId) setCreatedLinkId(newLinkId);
            toast.success(
              fileRequestMode
                ? mode === "edit"
                  ? t`Collect link updated`
                  : t`Collect link created`
                : mode === "edit"
                  ? t`Link updated successfully`
                  : mode === "duplicate"
                    ? t`Link duplicated successfully`
                    : t`Link created successfully`,
            );
            // Part of the save did not apply (e.g. the image upload failed).
            if (result.warning) {
              toast.warning(result.warning);
            }
            await invalidateOrgLinks(organizationSlug);
            reconcileLinkCatalogs(organizationSlug);
            if (mode === "create" && newLinkId) {
              form.reset();
              resetInitialValues();
              setPendingInvite(
                buildInviteLinkItem({
                  id: newLinkId,
                  name: values.name?.trim() || null,
                  linkType: fileRequestMode
                    ? LINK_TYPE.FILE_REQUEST_LINK
                    : dataRoomId
                      ? LINK_TYPE.DATAROOM_LINK
                      : LINK_TYPE.DOCUMENT_LINK,
                  documentId: fileRequestMode ? null : documentId,
                  dataRoomId: fileRequestMode
                    ? (fileRequestDestination.dataRoomId ?? null)
                    : dataRoomId,
                  key: result.data.key ?? values.key?.trim() ?? null,
                  domainSlug: values.domainId
                    ? (domains.find((domain) => domain.id === values.domainId)
                        ?.slug ?? null)
                    : null,
                }),
              );
              if (!fileRequestMode && dataRoomId) {
                setHasPendingPermChanges(false);
                setShowPermissionsSidebar(true);
              } else {
                onSuccess?.();
                closeSheet();
              }
            } else {
              form.reset();
              resetInitialValues();
              onSuccess?.();
              closeSheet();
            }
          } else {
            toast.error(result.error || t`Failed to save link`);
          }
        } catch {
          toast.error(t`Failed to save link`);
        }
      });
    },
    [
      mode,
      organizationSlug,
      form,
      closeSheet,
      onSuccess,
      submitLink,
      dataRoomId,
      documentId,
      domains,
      resetInitialValues,
      fileRequestMode,
      fileRequestDestination.needsDataRoom,
      fileRequestDestination.dataRoomId,
      advGate.dataReady,
      t,
      setCreatedLinkId,
      setPendingInvite,
      setHasPendingPermChanges,
      setShowPermissionsSidebar,
    ],
  );

  const handlePreview = useCallback(
    (values: LinkValues) => {
      if (!advGate.dataReady) return;
      startPreviewTransition(async () => {
        try {
          let newLinkId = previewLinkIdRef.current;
          if (!newLinkId) {
            const result = await submitLink(values, submitKeyRef);
            if (!result.success || !result.data.id) {
              toast.error(result.error || t`Failed to create link for preview`);
              return;
            }
            newLinkId = result.data.id;
            previewLinkIdRef.current = newLinkId;
          }
          const tokenResult = await generatePreviewToken({
            linkId: newLinkId,
            organizationId,
          });
          if (!tokenResult.success) {
            toast.error(
              tokenResult.error || t`Failed to generate preview token`,
            );
            return;
          }
          const previewUrl = buildLinkPreviewUrl(
            newLinkId,
            tokenResult.data.token,
            getAppUrl(),
          );
          submitKeyRef.current = null;
          previewLinkIdRef.current = null;
          await invalidateOrgLinks(organizationSlug);
          reconcileLinkCatalogs(organizationSlug);
          window.open(previewUrl, "_blank", "noopener,noreferrer");
          toast.info(t`Opening preview...`);
          form.reset();
          closeSheet();
        } catch {
          toast.error(t`Failed to create link for preview`);
        }
      });
    },
    [
      advGate.dataReady,
      organizationId,
      organizationSlug,
      form,
      closeSheet,
      submitLink,
      t,
    ],
  );

  const resetFormState = useCallback(() => {
    form.reset();
    resetInitialValues();
  }, [form, resetInitialValues]);

  return {
    handleSubmit,
    handlePreview,
    resetFormState,
    isSubmitPending,
    isPreviewPending,
    isBusy: isSubmitPending || isPreviewPending,
  };
}
