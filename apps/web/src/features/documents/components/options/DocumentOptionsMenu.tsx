"use client";

import { useMemo, useRef, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { asDocumentId, asOrganizationId } from "@hvelv/shared/lib/ids";
import { EllipsisVertical } from "@hvelv/ui/components/icons";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import type { ActionOutcome } from "@/features/auth/server";
import { runOrgDocDownloadWithToast } from "@/features/documents/shared/delivery/downloadOrgDocument";
import { updateDocSettings } from "@/lib/actions/doc";
import {
  isDownloadOnlyByFileProfile,
  isExternalDocumentType,
  isPageConvertibleType,
} from "@/lib/constants/fileTypes";
import {
  invalidateOrgAgreements,
  invalidateOrgContent,
  invalidateOrgDocs,
  invalidateRoomDocs,
} from "@/lib/query/invalidation";

import { buildDocumentOptions, renderOptionState } from "./documentOptions";

interface DocumentOptionsMenuProps {
  documentId: string;
  documentName: string;
  type: string | null;
  contentType: string | null;
  fileSize?: number | null | undefined;
  downloadOnly: boolean;
  viewOrientation: "HORIZONTAL" | "VERTICAL";
  organizationSlug: string;
  organizationId: string;
  dataroomId?: string | undefined;
  isAgreement: boolean;
  libraryVisible: boolean;
  hasRoomJunction: boolean;
  onDocumentUpdate?: (() => void) | undefined;
  onRename: () => void;
  onAssignTags: () => void;
  onSetLibraryVisible: (visible: boolean) => void;
  onTrash: () => boolean;
}

export function DocumentOptionsMenu({
  documentId,
  documentName,
  type,
  contentType,
  fileSize,
  downloadOnly,
  viewOrientation,
  organizationSlug,
  organizationId,
  dataroomId,
  isAgreement,
  libraryVisible,
  hasRoomJunction,
  onDocumentUpdate,
  onRename,
  onAssignTags,
  onSetLibraryVisible,
  onTrash,
}: DocumentOptionsMenuProps) {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const [pendingViewOrientation, setPendingViewOrientation] = useState<
    "HORIZONTAL" | "VERTICAL" | null
  >(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const orientationInFlightRef = useRef(false);
  const effectiveViewOrientation = pendingViewOrientation ?? viewOrientation;

  const handleToggleViewOrientation = () => {
    if (orientationInFlightRef.current) return;
    orientationInFlightRef.current = true;
    const newOrientation: "HORIZONTAL" | "VERTICAL" =
      effectiveViewOrientation === "HORIZONTAL" ? "VERTICAL" : "HORIZONTAL";
    setPendingViewOrientation(newOrientation);

    const updatePromise = updateDocSettings({
      documentId: asDocumentId(documentId),
      viewOrientation: newOrientation,
      organizationId: asOrganizationId(organizationId),
    }).then(async (result) => {
      // Await invalidation so the toast settles on refreshed list/counts.
      if (result.success) {
        try {
          await Promise.all([
            invalidateOrgDocs(organizationSlug),
            ...(dataroomId
              ? [invalidateRoomDocs(organizationSlug, dataroomId)]
              : []),
          ]);
        } catch (error) {
          console.error("Settings saved but refresh failed:", error);
        }
      }
      return result;
    });
    void updatePromise.then(
      () => {
        orientationInFlightRef.current = false;
      },
      () => {
        orientationInFlightRef.current = false;
      },
    );

    toast.promise(updatePromise, {
      loading: t`Updating view orientation...`,
      success: (result: ActionOutcome<void>) => {
        setPendingViewOrientation(null);
        if (result.success) {
          onDocumentUpdate?.();
          const orientationLabel = newOrientation.toLowerCase();
          return t`View orientation changed to ${orientationLabel}`;
        }
        throw new Error(result.error || t`Failed to update view orientation`);
      },
      error: (error: unknown) => {
        setPendingViewOrientation(null);
        return error instanceof Error
          ? error.message
          : t`Failed to update view orientation`;
      },
    });
  };

  const handleToggleDownloadOnly = () => {
    const newDownloadOnly = !downloadOnly;

    const updatePromise = updateDocSettings({
      documentId: asDocumentId(documentId),
      downloadOnly: newDownloadOnly,
      organizationId: asOrganizationId(organizationId),
    }).then(async (result) => {
      if (result.success) {
        try {
          await Promise.all([
            invalidateOrgDocs(organizationSlug),
            ...(dataroomId
              ? [invalidateRoomDocs(organizationSlug, dataroomId)]
              : []),
          ]);
        } catch (error) {
          console.error("Settings saved but refresh failed:", error);
        }
      }
      return result;
    });

    toast.promise(updatePromise, {
      loading: t`Updating document settings...`,
      success: (result: ActionOutcome<void>) => {
        if (result.success) {
          onDocumentUpdate?.();
          return newDownloadOnly
            ? t`Document is now download only`
            : t`Document is now viewable`;
        }
        throw new Error(result.error || t`Failed to update document`);
      },
      error: (error: unknown) =>
        error instanceof Error ? error.message : t`Failed to update document`,
    });
  };

  const handleMakeAgreement = () => {
    const updatePromise = updateDocSettings({
      documentId: asDocumentId(documentId),
      isAgreement: true,
      organizationId: asOrganizationId(organizationId),
    }).then(async (result) => {
      if (result.success) {
        try {
          await Promise.all([
            invalidateOrgDocs(organizationSlug),
            invalidateOrgContent(organizationSlug),
            invalidateOrgAgreements(organizationSlug),
            ...(dataroomId
              ? [invalidateRoomDocs(organizationSlug, dataroomId)]
              : []),
          ]);
        } catch (error) {
          console.error("Settings saved but refresh failed:", error);
        }
      }
      return result;
    });

    toast.promise(updatePromise, {
      loading: t`Making document an agreement...`,
      success: (result: ActionOutcome<void>) => {
        if (result.success) {
          onDocumentUpdate?.();
          return t`Document is now an agreement`;
        }
        throw new Error(result.error || t`Failed to update document`);
      },
      error: (error: unknown) =>
        error instanceof Error ? error.message : t`Failed to update document`,
    });
  };

  const handleDownload = () => {
    runOrgDocDownloadWithToast(
      {
        organizationSlug,
        documentId: asDocumentId(documentId),
        documentName,
        dataroomId,
      },
      {
        loading: t`Preparing download...`,
        success: t`File downloaded successfully`,
        error: (error: unknown) =>
          error instanceof Error
            ? error.message
            : t`Failed to download document`,
      },
    );
  };

  const isAutoDownloadOnly =
    type && contentType
      ? isDownloadOnlyByFileProfile({
          type,
          contentType,
          fileSize,
        })
      : false;

  const showViewOrientationOption =
    !isAgreement && (contentType ? isPageConvertibleType(contentType) : false);

  const showDownloadOnlyToggle =
    !isAutoDownloadOnly && !isExternalDocumentType(type);

  const showAgreementOption =
    !isAgreement &&
    !isExternalDocumentType(type) &&
    (type === "pdf" || contentType === "application/pdf");

  const options = useMemo(
    () =>
      buildDocumentOptions({
        showViewOrientationOption,
        showDownloadOnlyToggle,
        showAgreementOption,
        viewOrientation: effectiveViewOrientation,
        downloadOnly,
        isAgreement,
        libraryVisible,
        hasRoomJunction,
        translate,
      }),
    [
      showViewOrientationOption,
      showDownloadOnlyToggle,
      showAgreementOption,
      effectiveViewOrientation,
      downloadOnly,
      isAgreement,
      libraryVisible,
      hasRoomJunction,
      translate,
    ],
  );

  const handleAction = (action: string | null) => {
    switch (action) {
      case "rename":
        onRename();
        break;
      case "assign-tags":
        onAssignTags();
        break;
      case "download":
        handleDownload();
        break;
      case "show-in-library":
        onSetLibraryVisible(true);
        break;
      case "hide-from-library":
        onSetLibraryVisible(false);
        break;
      case "delete":
        setConfirmDelete(true);
        break;
      case "view-orientation":
        handleToggleViewOrientation();
        break;
      case "download-only":
        handleToggleDownloadOnly();
        break;
      case "make-agreement":
        handleMakeAgreement();
        break;
      case null:
      default:
        break;
    }
  };

  return (
    <>
      <DropdownSelect
        value={null}
        placeholder={t`Options`}
        showSearch={false}
        showChevron={false}
        contentAlign="end"
        menuLabel={t`Options`}
        triggerClassName="size-8 shrink-0 border bg-background p-0 shadow-xs hover:bg-muted/50 data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
        renderTrigger={() => (
          <EllipsisVertical className="h-4 w-4" aria-hidden />
        )}
        options={options}
        renderOptionRight={(opt) =>
          renderOptionState(opt, {
            viewOrientation: effectiveViewOrientation,
            downloadOnly,
          })
        }
        onValueChange={handleAction}
      />
      <ConfirmAlertDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={<Trans>Move document to trash?</Trans>}
        description={t`You can restore it later from the trash.`}
        confirmLabel={t`Move to trash`}
        destructive
        onConfirm={() => {
          if (onTrash()) setConfirmDelete(false);
        }}
      />
    </>
  );
}
