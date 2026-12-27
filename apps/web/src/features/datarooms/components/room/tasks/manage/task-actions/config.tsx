"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { FileDown } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";

import type { BoardItemAction } from "@/features/datarooms/lib/boardItemAction";
import type { BoardItemActionType } from "@/features/datarooms/schemas/board";
import { FolderPickerMenu, useRoomUploadFolder } from "@/features/links";
import {
  DATAROOM_FOLDER_ROOT,
  normalizeFolderId,
  roomFolderIdFromPicker,
} from "@/features/sharing";
import { upsertTaskAction } from "@/lib/actions/board/itemAction";

import { useUploadCtl } from "./useUploadCtl";

const ActionUpload = dynamic(
  () => import("./upload").then((mod) => mod.ActionUpload),
  { ssr: false },
);

type ConfigBase = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemId: string;
  dataRoomId: string;
  organizationId: string;
  onSaved: (action: BoardItemAction) => void;
  onDeleted: () => void | Promise<void>;
};

export function ConfigFooter({
  onCancel,
  onSave,
  onDelete,
  isSaving = false,
  saveDisabled = false,
  saveType = "button" as const,
  showDelete = false,
  isDeleting = false,
  primaryLabel,
  onPrimary,
  primaryLoading = false,
  primaryDisabled = false,
}: {
  onCancel: () => void;
  onSave?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
  isSaving?: boolean | undefined;
  saveDisabled?: boolean | undefined;
  saveType?: "button" | "submit" | undefined;
  showDelete?: boolean | undefined;
  isDeleting?: boolean | undefined;
  primaryLabel?: string | undefined;
  onPrimary?: (() => void) | undefined;
  primaryLoading?: boolean | undefined;
  primaryDisabled?: boolean | undefined;
}) {
  const { t } = useLingui();
  const busy = isSaving || isDeleting || primaryLoading;

  return (
    <DialogFooter className="sm:justify-between">
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={busy}
        text={t`Cancel`}
      />
      <div className="flex items-center gap-2">
        {showDelete && onDelete ? (
          <Button
            type="button"
            variant="destructive"
            onClick={onDelete}
            loading={isDeleting}
            disabled={isSaving || primaryLoading}
            text={t`Delete`}
          />
        ) : null}
        {onPrimary && primaryLabel ? (
          <Button
            type="button"
            onClick={onPrimary}
            loading={primaryLoading}
            disabled={primaryDisabled || isDeleting}
            text={primaryLabel}
          />
        ) : null}
        {onSave || saveType === "submit" ? (
          <Button
            type={saveType}
            onClick={saveType === "button" ? onSave : undefined}
            loading={isSaving}
            disabled={saveDisabled || isDeleting}
            text={t`Save`}
          />
        ) : null}
      </div>
    </DialogFooter>
  );
}

function ConfigLinkDialog({
  initialAction,
  ...base
}: ConfigBase & {
  initialAction?: Extract<BoardItemAction, { type: "LINK" }> | undefined;
}) {
  const {
    open,
    onOpenChange,
    itemId,
    dataRoomId,
    organizationId,
    onSaved,
    onDeleted,
  } = base;
  const { t } = useLingui();
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const schema = useMemo(
    () =>
      z.object({
        linkName: z
          .string()
          .trim()
          .min(1, t`Name is required`)
          .max(120, t`Name is too long`),
        linkUrl: z
          .string()
          .trim()
          .min(1, t`URL is required`)
          .max(2048)
          .refine(
            (value) => {
              try {
                const n = /^https?:\/\//i.test(value)
                  ? value
                  : `https://${value}`;
                new URL(n);
                return true;
              } catch {
                return false;
              }
            },
            { error: t`Enter a valid URL` },
          ),
      }),
    [t],
  );

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { linkName: "", linkUrl: "" },
  });

  const handleOpenChange = (next: boolean) => {
    if (next) {
      form.reset({
        linkName: initialAction?.linkName ?? "",
        linkUrl: initialAction?.linkUrl ?? "",
      });
    }
    onOpenChange(next);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setIsSaving(true);
    try {
      const result = await upsertTaskAction({
        itemId,
        dataRoomId,
        organizationId,
        type: "LINK",
        linkName: values.linkName.trim(),
        linkUrl: values.linkUrl.trim(),
      });
      if (!result.success) {
        toast.error(t`Failed to save link`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }
      toast.success(t`Link saved`);
      onSaved(result.data);
      handleOpenChange(false);
    } catch (error) {
      console.error("Error saving task link action:", error);
      toast.error(t`Failed to save link`);
    } finally {
      setIsSaving(false);
    }
  });

  const onDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleted();
      handleOpenChange(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            <Trans>Configure link</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Add a name and URL. Assignees will see an open-link button on this
              task.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={onSubmit}>
            <DialogSection className="space-y-4">
              <FormField
                control={form.control}
                name="linkName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      <Trans>Name</Trans>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder={t`e.g., Company website`}
                        autoComplete="off"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="linkUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      <Trans>Link</Trans>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder={t`https://example.com`}
                        autoComplete="off"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </DialogSection>
            <ConfigFooter
              onCancel={() => handleOpenChange(false)}
              onDelete={() => void onDelete()}
              isSaving={isSaving}
              isDeleting={isDeleting}
              saveType="submit"
              showDelete={Boolean(initialAction)}
            />
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function ConfigDownloadDialog({
  organizationSlug,
  initialAction,
  ...base
}: ConfigBase & {
  organizationSlug: string;
  initialAction?:
    Extract<BoardItemAction, { type: "FILE_DOWNLOAD" }> | undefined;
}) {
  const {
    open,
    onOpenChange,
    itemId,
    dataRoomId,
    organizationId,
    onSaved,
    onDeleted,
  } = base;
  const { t } = useLingui();
  const upload = useUploadCtl();
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const onCreated = useCallback(
    async (doc: { id: string; name: string }) => {
      setIsSaving(true);
      try {
        const result = await upsertTaskAction({
          itemId,
          dataRoomId,
          organizationId,
          type: "FILE_DOWNLOAD",
          documentId: doc.id,
        });
        if (!result.success) {
          toast.error(t`Failed to save file download`, {
            description: result.error || t`An error occurred`,
          });
          return;
        }
        toast.success(t`File download saved`);
        onSaved(result.data);
        onOpenChange(false);
      } catch (error) {
        console.error("Error saving task file download action:", error);
        toast.error(t`Failed to save file download`);
      } finally {
        setIsSaving(false);
      }
    },
    [dataRoomId, itemId, onOpenChange, onSaved, organizationId, t],
  );

  const onDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleted();
      onOpenChange(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const busy = isSaving || isDeleting;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            <Trans>Configure file download</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Choose a file from your library. People with access to this task
              will see a download button.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-4">
          {initialAction ? (
            <div className="space-y-2">
              <Label>
                <Trans>Current file</Trans>
              </Label>
              <div className="bg-muted/40 flex items-center gap-2 rounded-lg border px-3 py-2.5">
                <FileDown
                  className="text-muted-foreground size-4 shrink-0"
                  aria-hidden
                />
                <span className="min-w-0 truncate text-sm font-medium">
                  {initialAction.documentName}
                </span>
              </div>
              <p className="text-muted-foreground text-xs">
                <Trans>Upload a new file below to replace it.</Trans>
              </p>
            </div>
          ) : null}
          <div className="space-y-2">
            <Label>
              {initialAction ? (
                <Trans>Replace file</Trans>
              ) : (
                <Trans>File</Trans>
              )}
            </Label>
            {open ? (
              <ActionUpload
                organizationSlug={organizationSlug}
                dataRoomId={dataRoomId}
                organizationId={organizationId}
                uploadDestination="organization"
                onUploadingChange={upload.onUploadingChange}
                register={upload.register}
                onDocumentCreated={onCreated}
                disabled={busy}
              />
            ) : null}
          </div>
        </DialogSection>
        <ConfigFooter
          onCancel={() => onOpenChange(false)}
          onDelete={() => void onDelete()}
          isSaving={isSaving}
          isDeleting={isDeleting}
          showDelete={Boolean(initialAction)}
          primaryLabel={t`Upload and attach`}
          onPrimary={upload.startUpload}
          primaryLoading={upload.isUploading}
          primaryDisabled={busy}
        />
      </DialogContent>
    </Dialog>
  );
}

function FolderPicker({
  organizationId,
  dataRoomId,
  initialFolderId,
  disabled,
  onChange,
}: {
  organizationId: string;
  dataRoomId: string;
  initialFolderId: string;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const { t } = useLingui();
  const { folders, loaded, folderId, setFolderId } = useRoomUploadFolder({
    enabled: true,
    organizationId,
    dataRoomId,
    initialFolderId,
  });

  return (
    <FolderPickerMenu
      value={normalizeFolderId(folderId)}
      onChange={(id) => {
        const next = roomFolderIdFromPicker(id);
        setFolderId(next);
        onChange(next);
      }}
      folders={folders}
      rootLabel={t`Data room (root)`}
      disabled={disabled || !loaded}
      ariaLabel={t`Select folder`}
    />
  );
}

function ConfigUploadDialog({
  initialAction,
  ...base
}: ConfigBase & {
  initialAction?: Extract<BoardItemAction, { type: "FILE_UPLOAD" }> | undefined;
}) {
  const {
    open,
    onOpenChange,
    itemId,
    dataRoomId,
    organizationId,
    onSaved,
    onDeleted,
  } = base;
  const { t } = useLingui();
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const folderIdRef = useRef(DATAROOM_FOLDER_ROOT);

  const initialFolderId =
    initialAction?.uploadNodeId == null
      ? DATAROOM_FOLDER_ROOT
      : initialAction.uploadNodeId;
  const pickerKey = open ? `${itemId}:${initialFolderId}` : "closed";

  const handleOpenChange = (next: boolean) => {
    if (next) folderIdRef.current = initialFolderId;
    onOpenChange(next);
  };

  const onSave = async () => {
    setIsSaving(true);
    try {
      const result = await upsertTaskAction({
        itemId,
        dataRoomId,
        organizationId,
        type: "FILE_UPLOAD",
        uploadNodeId: folderIdRef.current,
      });
      if (!result.success) {
        toast.error(t`Failed to save upload destination`, {
          description: result.error || t`An error occurred`,
        });
        return;
      }
      toast.success(t`Upload destination saved`);
      onSaved(result.data);
      handleOpenChange(false);
    } catch (error) {
      console.error("Error saving task upload action:", error);
      toast.error(t`Failed to save upload destination`);
    } finally {
      setIsSaving(false);
    }
  };

  const onDelete = async () => {
    setIsDeleting(true);
    try {
      await onDeleted();
      handleOpenChange(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            <Trans>Configure upload file</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              Choose where files are saved when someone uses the upload button
              on this task.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogSection className="space-y-2">
          <Label htmlFor="task-upload-folder">
            <Trans>Upload folder</Trans>
          </Label>
          {open ? (
            <FolderPicker
              key={pickerKey}
              organizationId={organizationId}
              dataRoomId={dataRoomId}
              initialFolderId={initialFolderId}
              disabled={isSaving || isDeleting}
              onChange={(id) => {
                folderIdRef.current = id;
              }}
            />
          ) : null}
        </DialogSection>
        <ConfigFooter
          onCancel={() => handleOpenChange(false)}
          onDelete={() => void onDelete()}
          onSave={() => void onSave()}
          isSaving={isSaving}
          isDeleting={isDeleting}
          saveDisabled={isSaving || isDeleting}
          showDelete={Boolean(initialAction)}
        />
      </DialogContent>
    </Dialog>
  );
}

export function ActionConfigureDialog({
  type,
  open,
  onOpenChange,
  organizationSlug,
  itemId,
  dataRoomId,
  organizationId,
  currentAction,
  onSaved,
  onDeleted,
}: {
  type: BoardItemActionType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationSlug: string;
  itemId: string;
  dataRoomId: string;
  organizationId: string;
  currentAction: BoardItemAction | null;
  onSaved: (action: BoardItemAction) => void;
  onDeleted: () => void | Promise<void>;
}) {
  const base = {
    open,
    onOpenChange,
    itemId,
    dataRoomId,
    organizationId,
    onSaved,
    onDeleted,
  };

  switch (type) {
    case "LINK":
      return (
        <ConfigLinkDialog
          {...base}
          initialAction={
            currentAction?.type === "LINK" ? currentAction : undefined
          }
        />
      );
    case "FILE_DOWNLOAD":
      return (
        <ConfigDownloadDialog
          {...base}
          organizationSlug={organizationSlug}
          initialAction={
            currentAction?.type === "FILE_DOWNLOAD" ? currentAction : undefined
          }
        />
      );
    case "FILE_UPLOAD":
      return (
        <ConfigUploadDialog
          {...base}
          initialAction={
            currentAction?.type === "FILE_UPLOAD" ? currentAction : undefined
          }
        />
      );
  }
}
