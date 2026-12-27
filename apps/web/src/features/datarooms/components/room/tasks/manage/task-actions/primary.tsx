"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Download,
  ExternalLink,
  FolderUp,
  Upload,
} from "@hvelv/ui/components/icons";
import { Label } from "@hvelv/ui/components/label";

import {
  NewFileLinkPermsSheet,
  type NewFilePermDoc,
  type NewFilePermLink,
} from "@/features/content";
import {
  downloadTaskDoc,
  openTaskLink,
  type BoardItemAction,
} from "@/features/datarooms/lib/boardItemAction";
import {
  approveSheetKey,
  buildApproveDocs,
  mutateAfterContentChange,
  toastApproveSkipped,
  tryOpenApprovePrompt,
} from "@/features/datarooms/shared/approveEachPrompt.ts";
import { DATAROOM_FOLDER_ROOT } from "@/features/sharing";

import { ConfigFooter } from "./config";
import { useUploadCtl } from "./useUploadCtl";

const ActionUpload = dynamic(
  () => import("./upload").then((mod) => mod.ActionUpload),
  { ssr: false },
);

function LinkBtn({
  action,
  disabled,
  className,
}: {
  action: Extract<BoardItemAction, { type: "LINK" }>;
  disabled: boolean;
  className?: string | undefined;
}) {
  return (
    <Button
      type="button"
      className={className}
      disabled={disabled}
      icon={<ExternalLink className="size-4" />}
      text={action.linkName}
      onClick={() => openTaskLink(action.linkUrl)}
    />
  );
}

function DownloadBtn({
  action,
  organizationSlug,
  disabled,
  className,
}: {
  action: Extract<BoardItemAction, { type: "FILE_DOWNLOAD" }>;
  organizationSlug: string;
  disabled: boolean;
  className?: string | undefined;
}) {
  const { t } = useLingui();
  const [loading, setLoading] = useState(false);

  return (
    <Button
      type="button"
      className={className}
      disabled={disabled}
      loading={loading}
      icon={<Download className="size-4" />}
      text={t`Download`}
      onClick={() => {
        setLoading(true);
        void downloadTaskDoc(
          organizationSlug,
          action.documentId,
          action.documentName,
        )
          .catch((error: unknown) => {
            console.error("Task action download error:", error);
            toast.error(t`Download failed`, {
              description: t`Please try again.`,
            });
          })
          .finally(() => setLoading(false));
      }}
    />
  );
}

function UploadBtn({
  action,
  organizationSlug,
  dataRoomId,
  organizationId,
  disabled,
  className,
}: {
  action: Extract<BoardItemAction, { type: "FILE_UPLOAD" }>;
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
  disabled: boolean;
  className?: string | undefined;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const [permSheetOpen, setPermSheetOpen] = useState(false);
  const [permDocs, setPermDocs] = useState<NewFilePermDoc[]>([]);
  const [permLinks, setPermLinks] = useState<NewFilePermLink[]>([]);
  const upload = useUploadCtl();
  const folderId =
    action.uploadNodeId === null ? DATAROOM_FOLDER_ROOT : action.uploadNodeId;

  const onDone = useCallback(
    async (doc: {
      id: string;
      name: string;
      contentType?: string | null | undefined;
    }) => {
      await mutateAfterContentChange(organizationSlug, dataRoomId);

      const promptDocuments = buildApproveDocs(
        doc.contentType
          ? {
              documentsFromFolderAdd: [
                { id: doc.id, name: doc.name, contentType: doc.contentType },
              ],
            }
          : {
              documentIdsFromDirectAdd: [doc.id],
              directAddNameById: new Map([[doc.id, doc.name]]),
            },
        t,
      );

      const promptResult = await tryOpenApprovePrompt({
        organizationId,
        dataRoomId,
        documents: promptDocuments,
        failureDescription: t`File was uploaded; you can set link file permissions later.`,
        logLabel: "listApproveLinks failed after task action upload:",
        translate: t,
      });

      const uploadFolderName = action.uploadFolderName;
      toast.success(t`File uploaded`, {
        description: t`Saved to ${uploadFolderName}.`,
      });
      setOpen(false);

      if (promptResult.shouldDeferParentClose) {
        setPermDocs(promptResult.documents);
        setPermLinks(promptResult.links);
        setPermSheetOpen(true);
      }
    },
    [action.uploadFolderName, dataRoomId, organizationId, organizationSlug, t],
  );

  return (
    <>
      <Button
        type="button"
        className={className}
        disabled={disabled}
        icon={<Upload className="size-4" />}
        text={t`Upload file`}
        onClick={() => setOpen(true)}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              <Trans>Upload file</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>
                Select one file to upload. It will be saved to the folder below.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogSection className="space-y-4">
            <div className="space-y-2">
              <Label>
                <Trans>Destination folder</Trans>
              </Label>
              <div className="bg-muted/40 flex items-center gap-2 rounded-lg border px-3 py-2.5">
                <FolderUp
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden
                />
                <span className="min-w-0 truncate text-sm font-medium">
                  {action.uploadFolderName}
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label>
                <Trans>File</Trans>
              </Label>
              {open ? (
                <ActionUpload
                  organizationSlug={organizationSlug}
                  dataRoomId={dataRoomId}
                  organizationId={organizationId}
                  uploadDestination="dataroom"
                  uploadNodeId={folderId}
                  onUploadingChange={upload.onUploadingChange}
                  register={upload.register}
                  onDocumentCreated={onDone}
                />
              ) : null}
            </div>
          </DialogSection>
          <ConfigFooter
            onCancel={() => setOpen(false)}
            primaryLabel={t`Upload`}
            onPrimary={upload.startUpload}
            primaryLoading={upload.isUploading}
          />
        </DialogContent>
      </Dialog>

      <NewFileLinkPermsSheet
        key={approveSheetKey(permDocs, permLinks)}
        open={permSheetOpen}
        documents={permDocs}
        links={permLinks}
        dataRoomId={dataRoomId}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
        onClose={(reason) => {
          if (reason === "dismissed") {
            toastApproveSkipped(t);
          }
          setPermSheetOpen(false);
          setPermDocs([]);
          setPermLinks([]);
        }}
      />
    </>
  );
}

export function ActionPrimary({
  action,
  organizationSlug,
  dataRoomId,
  organizationId,
  disabled = false,
  className,
}: {
  action: BoardItemAction;
  organizationSlug: string;
  dataRoomId: string;
  organizationId: string;
  disabled?: boolean | undefined;
  className?: string | undefined;
}) {
  switch (action.type) {
    case "LINK":
      return (
        <LinkBtn action={action} disabled={disabled} className={className} />
      );
    case "FILE_DOWNLOAD":
      return (
        <DownloadBtn
          action={action}
          organizationSlug={organizationSlug}
          disabled={disabled}
          className={className}
        />
      );
    case "FILE_UPLOAD":
      return (
        <UploadBtn
          action={action}
          organizationSlug={organizationSlug}
          dataRoomId={dataRoomId}
          organizationId={organizationId}
          disabled={disabled}
          className={className}
        />
      );
  }
}
