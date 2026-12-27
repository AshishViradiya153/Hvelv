"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";
import type { UploadResult } from "@uppy/core";
import ScreenCapture from "@uppy/screen-capture";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { Upload } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { AGREEMENT_FILE_EXTENSIONS } from "@/features/agreements/shared/agreementFile";
import {
  lockIcon,
  useAttachPlanFileGate,
  usePlanFileGate,
  type AdvancedGate,
} from "@/features/billing";
import {
  NewFileLinkPermsSheet,
  type NewFilePermDoc,
  type NewFilePermLink,
} from "@/features/content";
import {
  approveSheetKey,
  buildApproveDocs,
  toastApproveSkipped,
  tryOpenApprovePrompt,
} from "@/features/datarooms";
import { useActiveOrganization } from "@/features/organization";
import { bindUppyOrg } from "@/hooks/upload/uppyFactory";
import type { UploadBody, UploadMeta } from "@/hooks/upload/useUppy";
import { useUppyInstance } from "@/hooks/upload/useUppyInstance";
import { createDocument } from "@/lib/actions/doc";
import { getUploadNote } from "@/lib/constants/fileTypes";
import {
  invalidateOrgAgreements,
  invalidateOrgContent,
  invalidateOrgDocs,
  invalidateRoomCaches,
  invalidateRoomDocs,
} from "@/lib/query/invalidation";
import { decodeTusKey } from "@/lib/utils/upload/paths";
import {
  mergeRestrictions,
  setupUploadValidation,
} from "@/lib/utils/upload/uppyLimits";

import {
  AgreementSaveDialog,
  type AgreementSavePayload,
} from "./AgreementSaveDialog";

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

interface UploadAgreementPdfProps {
  organizationSlug: string;
  ndaGate: AdvancedGate;
}

export function UploadAgreementPdf({
  organizationSlug,
  ndaGate,
}: UploadAgreementPdfProps) {
  const { t, i18n } = useLingui();
  const tr = React.useMemo(() => msgTr(i18n), [i18n]);
  const { activeOrganization } = useActiveOrganization();

  const [isSaveLocationOpen, setIsSaveLocationOpen] = React.useState(false);
  const [isUploadOpen, setIsUploadOpen] = React.useState(false);
  const [isUploadProgressOpen, setIsUploadProgressOpen] = React.useState(false);
  const [newFilePermsOpen, setNewFilePermsOpen] = React.useState(false);
  const [pendingPermDocs, setPendingPermDocs] = React.useState<
    NewFilePermDoc[]
  >([]);
  const [newFilePermissionsLinks, setNewFilePermissionsLinks] = React.useState<
    NewFilePermLink[]
  >([]);
  const [promptRoomId, setPromptRoomId] = React.useState<string | null>(null);
  const [pendingSaveTarget, setPendingSaveTarget] =
    React.useState<AgreementSavePayload | null>(null);
  const pendingSaveTargetRef = React.useRef<AgreementSavePayload | null>(null);

  const pageCountMapRef = React.useRef<Map<string, number | null>>(new Map());

  const planFiles = usePlanFileGate({
    organizationSlug,
    extraExts: AGREEMENT_FILE_EXTENSIONS,
  });

  const openUploadFlow = React.useCallback(() => {
    ndaGate.guard(() => {
      pendingSaveTargetRef.current = null;
      setPendingSaveTarget(null);
      setIsSaveLocationOpen(true);
    });
  }, [ndaGate]);

  const uppy = useUppyInstance({
    restrictions: {
      ...mergeRestrictions(),
      maxNumberOfFiles: 1,
    },
    allowMultipleUploads: false,
    allowMultipleUploadBatches: false,
  });

  React.useEffect(() => {
    const pageCounts = pageCountMapRef.current;
    return () => {
      pageCounts.clear();
    };
  }, [pageCountMapRef]);

  useAttachPlanFileGate(uppy, planFiles);

  useKeyboardShortcut("u", openUploadFlow, {
    priority: 1,
    enabled: ndaGate.dataReady,
  });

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
      setIsUploadOpen(false);
      setIsUploadProgressOpen(true);
    };

    uppy.on("upload", onUploadStart);
    return () => {
      uppy.off("upload", onUploadStart);
    };
  }, [uppy]);

  return (
    <>
      <Button
        icon={lockIcon(ndaGate.locked, <Upload className="h-4 w-4" />)}
        text={t`Upload`}
        disabled={!ndaGate.dataReady}
        shortcut={
          <KbdGroup>
            <Kbd>U</Kbd>
          </KbdGroup>
        }
        onClick={openUploadFlow}
      />

      <AgreementSaveDialog
        open={isSaveLocationOpen}
        onOpenChange={setIsSaveLocationOpen}
        organizationSlug={organizationSlug}
        onConfirm={(payload) => {
          pendingSaveTargetRef.current = payload;
          setPendingSaveTarget(payload);
          setIsSaveLocationOpen(false);
          setIsUploadOpen(true);
        }}
      />

      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => {
          setIsUploadOpen(false);
        }}
        folderId={
          pendingSaveTarget?.destination === "all_documents"
            ? pendingSaveTarget.folderId
            : null
        }
        dataRoomId={
          pendingSaveTarget?.destination === "dataroom"
            ? pendingSaveTarget.dataRoomId
            : null
        }
        uppyInstance={uppy}
        pageCountMapRef={pageCountMapRef}
        skipDocumentCreation
        fileManagerSelectionType="files"
        onUploadComplete={async (result: UploadResultType) => {
          const file = result.successful?.[0];
          if (!file?.uploadURL) {
            toast.error(t`Upload failed`, {
              description: file
                ? t`No upload URL found`
                : t`No file found in upload result`,
            });
            return;
          }

          const s3Key = decodeTusKey(file.uploadURL);
          if (!s3Key) {
            toast.error(t`Failed to decode upload key`);
            return;
          }

          const numPages = pageCountMapRef.current.get(file.id) ?? undefined;

          const target = pendingSaveTargetRef.current;
          if (!target) {
            toast.error(t`Upload failed`, {
              description: t`Save location was lost. Close the dialog and try again.`,
            });
            return;
          }

          if (!activeOrganization?.id) {
            toast.error(t`Upload failed`, {
              description: t`Organization not loaded. Please try again.`,
            });
            return;
          }

          const response =
            target.destination === "all_documents"
              ? await createDocument({
                  name: file.name,
                  key: s3Key,
                  contentType: file.type,
                  fileSize: file.size ?? null,
                  numPages: typeof numPages === "number" ? numPages : undefined,
                  destinationFolderId: target.folderId,
                  dataRoomId: null,
                  organizationId: activeOrganization.id,
                  isAgreement: true,
                })
              : await createDocument({
                  name: file.name,
                  key: s3Key,
                  contentType: file.type,
                  fileSize: file.size ?? null,
                  numPages: typeof numPages === "number" ? numPages : undefined,
                  dataRoomId: target.dataRoomId,
                  roomTargetFolderId: target.roomFolderId,
                  isRoomRootUpload: target.roomFolderId === null,
                  organizationId: activeOrganization.id,
                  isAgreement: true,
                });

          if (!response.success) {
            toast.error(t`Upload completed but failed to save document`, {
              description: response.error,
            });
            return;
          }

          if (target.destination === "dataroom" && activeOrganization.id) {
            const promptDocuments = buildApproveDocs(
              {
                documentIdsFromDirectAdd: [response.data.id],
                directAddNameById: new Map([[response.data.id, file.name]]),
              },
              (message) => i18n._(message),
            );
            const promptResult = await tryOpenApprovePrompt({
              organizationId: activeOrganization.id,
              dataRoomId: target.dataRoomId,
              documents: promptDocuments,
              failureDescription: t`Agreement was added; you can set link file permissions later.`,
              logLabel:
                "listApproveLinks failed after agreement upload to dataroom:",
              translate: (message) => i18n._(message),
            });
            if (promptResult.shouldDeferParentClose) {
              setPromptRoomId(promptResult.dataRoomId);
              setPendingPermDocs(promptResult.documents);
              setNewFilePermissionsLinks(promptResult.links);
              setNewFilePermsOpen(true);
            }
          }

          pendingSaveTargetRef.current = null;
          setPendingSaveTarget(null);
          setIsUploadProgressOpen(false);
          await invalidateOrgAgreements(organizationSlug);
          await invalidateOrgDocs(organizationSlug);
          if (target.destination === "all_documents") {
            await invalidateOrgContent(organizationSlug);
          } else {
            await Promise.all([
              invalidateRoomCaches(organizationSlug, target.dataRoomId),
              invalidateRoomDocs(organizationSlug, target.dataRoomId),
            ]);
          }
          toast.success(t`Agreement added`);
        }}
        title={t`Upload agreement`}
        description=""
        note={getUploadNote(tr, planFiles.extensions)}
      />

      <UploadProgressModal
        uppy={uppy}
        isOpen={isUploadProgressOpen}
        onClose={() => setIsUploadProgressOpen(false)}
      />

      {planFiles.LimitDialog}

      <NewFileLinkPermsSheet
        key={approveSheetKey(pendingPermDocs, newFilePermissionsLinks)}
        open={newFilePermsOpen}
        documents={pendingPermDocs}
        links={newFilePermissionsLinks}
        dataRoomId={promptRoomId}
        organizationId={activeOrganization?.id ?? null}
        organizationSlug={organizationSlug}
        onClose={(reason) => {
          if (reason === "dismissed") {
            toastApproveSkipped((message) => i18n._(message));
          }
          setNewFilePermsOpen(false);
          setPendingPermDocs([]);
          setNewFilePermissionsLinks([]);
          setPromptRoomId(null);
        }}
      />
    </>
  );
}
