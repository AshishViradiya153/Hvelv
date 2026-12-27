"use client";

import { useLingui } from "@lingui/react/macro";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { DropOverlay } from "@/components/common/DropOverlay";
import { FileRequestDashboard, UploadProgressModal } from "@/features/content";
import { clearUpdateMeta } from "@/features/sharing";

import type { ViewerUploadsEngine } from "./useViewerUploadsEngine";
import { ViewerUploadQuota } from "./ViewerUploadQuota";

type ViewerUploadChromeProps = {
  engine: ViewerUploadsEngine;
  showDragOverlay?: boolean | undefined;
  shortcutEnabled?: boolean | undefined;
};

export function ViewerUploadChrome({
  engine,
  showDragOverlay = false,
  shortcutEnabled = true,
}: ViewerUploadChromeProps) {
  const { t } = useLingui();
  const messages = engine.messages;

  useKeyboardShortcut("u", engine.onOpenUpload, {
    enabled: engine.uploadEnabled && shortcutEnabled,
    priority: 1,
  });

  const taskTitle = engine.activeBoardItemId
    ? engine.activeBoardItemTitle?.trim() || null
    : null;
  const title = engine.replaceDocumentId
    ? engine.updateDialogTitle
    : taskTitle
      ? t`Upload to “${taskTitle}”`
      : engine.activeBoardItemId
        ? t`Upload to task`
        : messages.uploadTitle;

  return (
    <>
      {showDragOverlay && engine.isDragOver ? (
        <DropOverlay
          title={
            engine.allowFolderUpload
              ? t`Drop your files or folders here`
              : t`Drop your files here`
          }
        />
      ) : null}

      <Dialog
        open={engine.isUploadOpen}
        onOpenChange={(open) => {
          engine.setUploadOpen(open);
          if (!open && !engine.isUploading && !engine.replaceBusyRef.current) {
            engine.clearUpdateTarget();
            engine.clearChecklistTarget();
            if (engine.uppy) clearUpdateMeta(engine.uppy);
          }
          if (open) engine.setError(null);
        }}
      >
        <DialogContent
          size="xlarge"
          className="max-h-[90vh] gap-0 overflow-hidden p-0"
          hideClose={false}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription
              className={engine.replaceDocumentId ? undefined : "sr-only"}
            >
              {engine.replaceDocumentId
                ? engine.replaceDialogDescription
                : messages.uploadDialogDescription}
            </DialogDescription>
          </DialogHeader>
          <DialogSection className="flex-1 overflow-hidden pt-2">
            {engine.uppy ? (
              <FileRequestDashboard
                uppy={engine.uppy}
                note={
                  engine.replaceDocumentId
                    ? engine.replaceUploadNote
                    : engine.createUploadNote
                }
                theme={engine.dashboardTheme}
                allowFolderUpload={
                  engine.replaceDocumentId ? false : engine.allowFolderUpload
                }
                uploadTitle={
                  engine.replaceDocumentId ? engine.updateDialogTitle : title
                }
              />
            ) : (
              <div className="text-muted-foreground flex min-h-[320px] items-center justify-center text-sm">
                {messages.loadingUploader}
              </div>
            )}
            {engine.quota ? (
              <ViewerUploadQuota
                quota={engine.quota}
                className="mt-3 text-center"
              />
            ) : null}
            {engine.error ? (
              <p className="text-destructive mt-3 text-center text-sm">
                {engine.error}
              </p>
            ) : null}
          </DialogSection>
        </DialogContent>
      </Dialog>

      {engine.uppy ? (
        <UploadProgressModal
          uppy={engine.uppy}
          isOpen={engine.isUploadProgressOpen}
          onClose={() => engine.setIsUploadProgressOpen(false)}
          preventDismissUntilComplete
          tabCloseReminder={messages.dataroomTabCloseReminder}
        />
      ) : null}
    </>
  );
}
