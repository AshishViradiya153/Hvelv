"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";
import type { UploadResult } from "@uppy/core";
import ScreenCapture from "@uppy/screen-capture";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { ConfirmAlertDialog } from "@/components/common/ConfirmAlertDialog";
import {
  AGREEMENT_FILE_EXTENSIONS,
  isSupportedAgreementFile,
} from "@/features/agreements/shared/agreementFile";
import { useAttachPlanFileGate, usePlanFileGate } from "@/features/billing";
import { versionAllowedExtensions } from "@/features/documents";
import { useActiveOrganization } from "@/features/organization";
import { bindUppyOrg } from "@/hooks/upload/uppyFactory";
import type { UploadBody, UploadMeta } from "@/hooks/upload/useUppy";
import { useUppyInstance } from "@/hooks/upload/useUppyInstance";
import { addDocVersion } from "@/lib/actions/doc";
import {
  docTypeFromExt,
  getExtensionFromMime,
  getFileCategoryFromMime,
  getUploadNote,
} from "@/lib/constants/fileTypes";
import {
  invalidateOrgAgreements,
  invalidateOrgDocs,
} from "@/lib/query/invalidation";
import { decodeTusKey } from "@/lib/utils/upload/paths";
import {
  mergeRestrictions,
  setupUploadValidation,
} from "@/lib/utils/upload/uppyLimits";
import { hasActiveUploads } from "@/lib/utils/upload/uppyState";

const UploadModal = dynamic(
  () =>
    import("@/features/content").then((m) => ({
      default: m.UploadModal,
    })),
  { ssr: false },
);

const UploadProgressModal = dynamic(
  () =>
    import("@/features/content").then((m) => ({
      default: m.UploadProgressModal,
    })),
  { ssr: false },
);

type UploadResultType = UploadResult<UploadMeta, UploadBody>;

interface ReplaceAgreementButtonProps {
  documentId: string;
  documentContentType?: string | null | undefined;
  documentType?: string | null | undefined;
  organizationSlug: string;
  onSuccess?: (() => void) | undefined;
}

export function ReplaceAgreementButton({
  documentId,
  documentContentType,
  documentType: _documentType,
  organizationSlug,
  onSuccess,
}: ReplaceAgreementButtonProps) {
  const { t, i18n } = useLingui();
  const tr = React.useMemo(() => msgTr(i18n), [i18n]);
  const [isAlertOpen, setIsAlertOpen] = React.useState(true);
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [isUploadProgressOpen, setIsUploadProgressOpen] = React.useState(false);
  const isContinuingRef = React.useRef(false);
  const { activeOrganization } = useActiveOrganization();
  const pageCountMapRef = React.useRef<Map<string, number | null>>(new Map());
  const sheetNamesMapRef = React.useRef<Map<string, string[]>>(new Map());

  const planFiles = usePlanFileGate({
    organizationSlug,
    extraExts: versionAllowedExtensions(
      { contentType: documentContentType ?? null },
      AGREEMENT_FILE_EXTENSIONS,
    ),
  });

  const uppy = useUppyInstance({
    restrictions: {
      ...mergeRestrictions(),
      maxNumberOfFiles: 1,
    },
    autoProceed: false,
    allowMultipleUploads: false,
    allowMultipleUploadBatches: false,
  });

  useAttachPlanFileGate(uppy, planFiles);

  React.useEffect(() => {
    const pageCounts = pageCountMapRef.current;
    const sheetNames = sheetNamesMapRef.current;
    return () => {
      pageCounts.clear();
      sheetNames.clear();
    };
  }, [pageCountMapRef, sheetNamesMapRef]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const existingPlugin = uppy.getPlugin("ScreenCapture");
    if (!existingPlugin) {
      uppy.use(ScreenCapture);
    }

    return () => {
      const plugin = uppy.getPlugin("ScreenCapture");
      if (plugin) {
        plugin.uninstall();
      }
    };
  }, [uppy]);

  React.useEffect(() => {
    const cleanup = setupUploadValidation(uppy);
    return cleanup;
  }, [uppy]);

  React.useEffect(() => {
    bindUppyOrg(uppy, activeOrganization);
  }, [uppy, activeOrganization]);

  React.useEffect(() => {
    const onUploadStart = () => {
      const state = uppy.getState();
      const files = Object.values(state.files);
      if (files.length === 0) return;
      setIsModalOpen(false);
      setIsUploadProgressOpen(true);
    };

    uppy.on("upload", onUploadStart);
    return () => {
      uppy.off("upload", onUploadStart);
    };
  }, [uppy]);

  const handleUploadComplete = async (result: UploadResultType) => {
    const finish = () => {
      setIsUploadProgressOpen(false);
      onSuccess?.();
    };
    const file = result.successful?.[0];
    if (!file) {
      toast.error(t`Upload failed`);
      finish();
      return;
    }

    if (!file.uploadURL) {
      toast.error(t`Upload completed but no file URL received`);
      finish();
      return;
    }

    const s3Key = decodeTusKey(file.uploadURL);
    if (!s3Key) {
      toast.error(t`Failed to decode upload key`);
      finish();
      return;
    }

    const numPages = pageCountMapRef.current.get(file.id) ?? undefined;
    const sheetNames = sheetNamesMapRef.current.get(file.id);

    const fileName = file.name || "";
    const extension = fileName.split(".").pop() || undefined;
    const mimeExtension = getExtensionFromMime(file.type);
    // Type comes from the NEW file, never the replaced document: a legacy
    // row whose stored type diverges from its content category would stamp
    // the new version with the old type and misroute processing.
    const docType =
      docTypeFromExt(extension ?? null) || docTypeFromExt(mimeExtension);

    try {
      if (!activeOrganization?.id) {
        toast.error(t`Organization not loaded`);
        finish();
        return;
      }
      if (
        !isSupportedAgreementFile({
          type: docType ?? null,
          contentType: file.type,
          fileName: file.name,
        })
      ) {
        toast.error(t`This file type cannot be used as an agreement`);
        finish();
        return;
      }
      const docCategory = documentContentType
        ? getFileCategoryFromMime(documentContentType) || null
        : null;
      const uploadCategory = getFileCategoryFromMime(file.type) || null;
      if (
        docCategory ? uploadCategory !== docCategory : uploadCategory !== null
      ) {
        toast.error(t`New version must match the original file type.`);
        finish();
        return;
      }

      const response = await addDocVersion({
        documentId,
        organizationId: activeOrganization.id,
        key: s3Key,
        type: docType ?? undefined,
        contentType: file.type,
        fileSize: file.size ?? null,
        numPages: typeof numPages === "number" ? numPages : undefined,
        sheetNames,
        originalFileName: file.name,
      });

      if (!response.success) {
        toast.error(t`Failed to add new version`, {
          description: response.error,
        });
        finish();
        return;
      }

      finish();

      await invalidateOrgDocs(organizationSlug);
      await invalidateOrgAgreements(organizationSlug);

      toast.success(t`New version added`);
    } catch (error) {
      console.error("Error replacing agreement:", error);
      toast.error(t`Failed to replace agreement`, {
        description: t`An unexpected error occurred. Please try again.`,
      });
      finish();
    }
  };

  const handleAlertContinue = () => {
    isContinuingRef.current = true;
    setIsAlertOpen(false);
    setIsModalOpen(true);
  };

  const handleAlertCancel = () => {
    setIsAlertOpen(false);
    onSuccess?.();
  };

  const handleClose = () => {
    const isUploading = hasActiveUploads(uppy);

    if (isUploading) {
      setIsModalOpen(false);
      setIsUploadProgressOpen(true);
      return;
    }

    setIsModalOpen(false);
    setIsUploadProgressOpen(false);
    uppy.cancelAll();
    const files = Object.keys(uppy.getState().files);
    files.forEach((fileId) => {
      uppy.removeFile(fileId);
    });
    onSuccess?.();
  };

  return (
    <>
      <ConfirmAlertDialog
        open={isAlertOpen}
        onOpenChange={(open) => {
          if (!open && !isContinuingRef.current) {
            handleAlertCancel();
          }
          if (!open) {
            isContinuingRef.current = false;
          }
        }}
        title={t`Add New Agreement Version`}
        description={t`Replacing this agreement updates the document used by all existing links immediately. Viewers will need to accept the new version before they can continue.`}
        confirmLabel={t`Continue`}
        onConfirm={handleAlertContinue}
      />

      <UploadModal
        isOpen={isModalOpen}
        onClose={handleClose}
        uppyInstance={uppy}
        pageCountMapRef={pageCountMapRef}
        sheetNamesMapRef={sheetNamesMapRef}
        skipDocumentCreation
        fileManagerSelectionType="files"
        onUploadComplete={handleUploadComplete}
        title={t`Replace agreement`}
        description={t`Upload a new version of this agreement document`}
        note={getUploadNote(tr, planFiles.extensions)}
      />

      <UploadProgressModal
        uppy={uppy}
        isOpen={isUploadProgressOpen}
        onClose={handleClose}
      />

      {planFiles.LimitDialog}
    </>
  );
}
