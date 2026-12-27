"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import type { UploadResult } from "@uppy/core";
import ScreenCapture from "@uppy/screen-capture";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { FilePlus } from "@hvelv/ui/components/icons";

import { LazyLinkDialog } from "@/components/link/lazyLinkDialog";
import { LazyNotionDialog } from "@/components/notion/lazyNotionDialog";
import {
  allPlanExtensions,
  atCapacity,
  lockIcon,
  planExtensions,
  recommendedPlanForVersionCap,
  UpgradeDialogSlot,
  useAttachPlanFileGate,
  usePlanFileGate,
  versionsPerFileLimit,
} from "@/features/billing";
import { UploadModal, UploadProgressModal } from "@/features/content";
import useDocumentVersions from "@/features/documents/hooks/useDocumentVersions";
import {
  versionAllowedExtensions,
  versionSourceCategory,
} from "@/features/documents/shared/versions/versionUploadRules";
import {
  useActiveOrganization,
  useOrgSubscription,
} from "@/features/organization";
import { bindUppyOrg } from "@/hooks/upload/uppyFactory";
import type { UploadBody, UploadMeta } from "@/hooks/upload/useUppy";
import { useUppyInstance } from "@/hooks/upload/useUppyInstance";
import { addDocVersion } from "@/lib/actions/doc";
import { getUploadNote } from "@/lib/constants/fileTypes";
import { invalidateOrgDocs } from "@/lib/query/invalidation";
import { decodeTusKey } from "@/lib/utils/upload/paths";
import {
  mergeRestrictions,
  setupUploadValidation,
} from "@/lib/utils/upload/uppyLimits";

type Props = {
  documentId: string;
  organizationSlug: string;
  documentContentType?: string | null | undefined;
  documentType?: string | null | undefined;
  appearance?: "full" | "icon" | "responsive" | undefined;
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  hideTrigger?: boolean | undefined;
};

export function AddVersionButton({
  documentId,
  organizationSlug,
  documentContentType,
  documentType,
  appearance = "full",
  open,
  onOpenChange,
  hideTrigger = false,
}: Props) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploadProgressOpen, setIsUploadProgressOpen] = useState(false);
  const [isNotionOpen, setNotionOpen] = useState(false);
  const [isLinkOpen, setLinkOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const isNotionDocument = documentType === "notion";
  const isLinkDocument = documentType === "link";
  const { activeOrganization } = useActiveOrganization();
  const pageCountMapRef = useRef<Map<string, number | null>>(new Map());
  const sheetNamesMapRef = useRef<Map<string, string[]>>(new Map());
  const notifyClosed = useCallback(() => {
    onOpenChange?.(false);
  }, [onOpenChange]);

  const { subscription, isPending: subIsPending } = useOrgSubscription({
    organizationSlug,
  });
  const { total: versionTotal, isPending: versionsIsPending } =
    useDocumentVersions({
      organizationSlug,
      documentId,
    });

  const planKey = subscription?.planKey;
  const atVersionCap =
    !subIsPending &&
    !versionsIsPending &&
    atCapacity(versionsPerFileLimit(planKey), versionTotal);
  const versionDataReady = !subIsPending && !versionsIsPending;

  const fileCategory = versionSourceCategory({
    contentType: documentContentType ?? null,
  });
  const allowedFileExtensions = versionAllowedExtensions(
    { contentType: documentContentType ?? null },
    planKey ? planExtensions(planKey) : allPlanExtensions(),
  );

  const planFiles = usePlanFileGate({
    organizationSlug,
    extraExts: allowedFileExtensions,
  });

  const versionUppy = useUppyInstance({
    restrictions: {
      ...mergeRestrictions(),
      maxNumberOfFiles: 1,
    },
    autoProceed: false,
    allowMultipleUploads: false,
    allowMultipleUploadBatches: false,
  });

  useAttachPlanFileGate(versionUppy, planFiles);

  useEffect(() => {
    const pageCounts = pageCountMapRef.current;
    const sheetNames = sheetNamesMapRef.current;
    return () => {
      pageCounts.clear();
      sheetNames.clear();
    };
  }, [pageCountMapRef, sheetNamesMapRef]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!versionUppy.getPlugin("ScreenCapture")) {
      versionUppy.use(ScreenCapture);
    }
    return () => {
      versionUppy.getPlugin("ScreenCapture")?.uninstall();
    };
  }, [versionUppy]);

  useEffect(() => setupUploadValidation(versionUppy), [versionUppy]);

  useEffect(() => {
    bindUppyOrg(versionUppy, activeOrganization);
  }, [versionUppy, activeOrganization]);

  useEffect(() => {
    const onUploadStart = () => {
      if (Object.keys(versionUppy.getState().files).length === 0) return;
      setIsModalOpen(false);
      setIsUploadProgressOpen(true);
    };
    versionUppy.on("upload", onUploadStart);
    return () => {
      versionUppy.off("upload", onUploadStart);
    };
  }, [versionUppy]);

  const handleUploadComplete = useCallback(
    async (result: UploadResult<UploadMeta, UploadBody>) => {
      const file = result.successful?.[0];
      if (!file?.uploadURL) {
        setIsUploadProgressOpen(false);
        notifyClosed();
        toast.error(t`Upload failed`, {
          description: file
            ? t`No upload URL found`
            : t`No file found in upload result`,
        });
        return;
      }

      const s3Key = decodeTusKey(file.uploadURL);
      if (!s3Key) {
        setIsUploadProgressOpen(false);
        notifyClosed();
        toast.error(t`Failed to decode upload key`);
        return;
      }

      if (!activeOrganization?.id) {
        setIsUploadProgressOpen(false);
        notifyClosed();
        toast.error(t`Organization not loaded`);
        return;
      }

      try {
        const versionResult = await addDocVersion({
          documentId,
          organizationId: activeOrganization.id,
          key: s3Key,
          contentType: file.type || null,
          fileSize: file.size ?? null,
          numPages: pageCountMapRef.current.get(file.id) ?? undefined,
          sheetNames: sheetNamesMapRef.current.get(file.id),
          originalFileName: file.name || null,
        });

        setIsUploadProgressOpen(false);
        notifyClosed();
        if (versionResult.success) {
          const versionNumber = versionResult.data.versionNumber;
          await invalidateOrgDocs(organizationSlug);
          toast.success(t`New version added successfully`, {
            description: t`Version ${versionNumber} created`,
          });
          return;
        }
        toast.error(t`Failed to create version`, {
          description: versionResult.error || t`Unknown error occurred`,
        });
      } catch (error) {
        console.error("Error adding version:", error);
        setIsUploadProgressOpen(false);
        notifyClosed();
        toast.error(t`Failed to add version`, {
          description: t`An unexpected error occurred. Please try again.`,
        });
      }
    },
    [documentId, organizationSlug, activeOrganization?.id, notifyClosed, t],
  );

  // Notion + link share one dialog props shape, so one branch serves both.
  const externalVersionDialog = isNotionDocument
    ? { isOpen: isNotionOpen, setOpen: setNotionOpen, Dialog: LazyNotionDialog }
    : isLinkDocument
      ? { isOpen: isLinkOpen, setOpen: setLinkOpen, Dialog: LazyLinkDialog }
      : null;

  function handleAddVersion() {
    if (!versionDataReady) return;
    if (atVersionCap) {
      setUpgradeOpen(true);
      return;
    }
    if (externalVersionDialog) {
      externalVersionDialog.setOpen(true);
      return;
    }
    setIsModalOpen(true);
  }

  // Controlled open: route exactly once per open (when data is ready).
  // Re-routing on a later cap flip would stack dialogs or kill the upload.
  const [routedOpenKey, setRoutedOpenKey] = useState<string | null>(null);
  const openRouteKey = !open
    ? null
    : versionDataReady
      ? "routed"
      : routedOpenKey;
  if (openRouteKey !== routedOpenKey) {
    setRoutedOpenKey(openRouteKey);
    if (openRouteKey !== null) {
      if (atVersionCap) setUpgradeOpen(true);
      else if (isNotionDocument) setNotionOpen(true);
      else if (isLinkDocument) setLinkOpen(true);
      else setIsModalOpen(true);
    }
  }

  const versionIcon = lockIcon(atVersionCap, <FilePlus className="h-4 w-4" />);

  const iconButton = (
    <Button
      onClick={handleAddVersion}
      variant="secondary"
      size="icon"
      disabled={!versionDataReady}
      icon={versionIcon}
      aria-label={t`Add Version`}
      tooltip={t`Add Version`}
      className={appearance === "responsive" ? "sm:hidden" : undefined}
    />
  );

  const labeledButton = (
    <Button
      onClick={handleAddVersion}
      variant="secondary"
      disabled={!versionDataReady}
      icon={versionIcon}
      text={t`Add Version`}
      className={
        appearance === "responsive" ? "hidden sm:inline-flex" : undefined
      }
    />
  );

  const addButton = hideTrigger ? null : appearance === "icon" ? (
    iconButton
  ) : appearance === "responsive" ? (
    <>
      {iconButton}
      {labeledButton}
    </>
  ) : (
    labeledButton
  );

  const versionLimitDialog = (
    <UpgradeDialogSlot
      open={upgradeOpen}
      onOpenChange={(next) => {
        setUpgradeOpen(next);
        if (!next) notifyClosed();
      }}
      organizationSlug={organizationSlug}
      recPlanKey={recommendedPlanForVersionCap(planKey)}
      resource="versions"
    />
  );

  if (externalVersionDialog) {
    const { Dialog, isOpen, setOpen } = externalVersionDialog;
    return (
      <>
        {addButton}
        {isOpen ? (
          <Dialog
            isOpen={isOpen}
            onClose={() => {
              setOpen(false);
              notifyClosed();
            }}
            onSuccess={async () => {
              await invalidateOrgDocs(organizationSlug);
            }}
            documentId={documentId}
            mode="version"
            organizationId={activeOrganization?.id ?? ""}
          />
        ) : null}
        {versionLimitDialog}
      </>
    );
  }

  return (
    <>
      {addButton}
      <UploadModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          notifyClosed();
        }}
        uppyInstance={versionUppy}
        pageCountMapRef={pageCountMapRef}
        sheetNamesMapRef={sheetNamesMapRef}
        skipDocumentCreation={true}
        fileManagerSelectionType="files"
        title={t`Add Document Version`}
        description={
          fileCategory
            ? t`Upload a new version (${fileCategory} files only, single file)`
            : t`Upload a new version (single file)`
        }
        note={getUploadNote(tr, planFiles.extensions)}
        onUploadComplete={handleUploadComplete}
      />
      <UploadProgressModal
        uppy={versionUppy}
        isOpen={isUploadProgressOpen}
        onClose={() => {
          setIsUploadProgressOpen(false);
          notifyClosed();
          versionUppy.cancelAll();
          for (const fileId of Object.keys(versionUppy.getState().files)) {
            versionUppy.removeFile(fileId);
          }
        }}
      />
      {planFiles.LimitDialog}
      {versionLimitDialog}
    </>
  );
}
