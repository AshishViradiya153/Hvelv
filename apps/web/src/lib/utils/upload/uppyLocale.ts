"use client";

import { useMemo } from "react";
import { useLingui } from "@lingui/react/macro";

function restoreUppyPlaceholders(text: string): string {
  return text
    .replace(/\[browseFiles\]/g, "%{browseFiles}")
    .replace(/\[browseFolders\]/g, "%{browseFolders}")
    .replace(/\[smart_count\]/g, "%{smart_count}");
}

export type UppyFmSel = "files" | "folders" | "both" | "files_with_import";

export function nativeFileManagerProp(
  fileManagerSelectionType: UppyFmSel,
): "files" | "folders" | "both" {
  return fileManagerSelectionType === "files_with_import"
    ? "files"
    : fileManagerSelectionType;
}

export function uppyThemeFromResolved(
  resolvedTheme: string | undefined,
): "dark" | "light" | "auto" {
  if (resolvedTheme === "dark") return "dark";
  if (resolvedTheme === "light") return "light";
  return "auto";
}

/** Re-renders when the active Lingui locale changes. */
export function useUppyLocale(
  title: string,
  fileManagerSelectionType: UppyFmSel = "both",
) {
  const { t } = useLingui();

  return useMemo(() => {
    let dropPasteImportBoth: string;
    let browseFiles: string;
    let browseFolders: string;
    let dropHint: string;

    if (fileManagerSelectionType === "files") {
      dropPasteImportBoth = restoreUppyPlaceholders(
        t`Drop file here, or [browseFiles]`,
      );
      browseFiles = t`click to browse`;
      browseFolders = t`browse folders`;
      dropHint = t`Drag and Drop file here`;
    } else if (fileManagerSelectionType === "folders") {
      dropPasteImportBoth = restoreUppyPlaceholders(
        t`Drop folder here or [browseFolders]`,
      );
      browseFiles = t`browse files`;
      browseFolders = t`click to browse`;
      dropHint = t`Drag and Drop folder here`;
    } else if (fileManagerSelectionType === "files_with_import") {
      dropPasteImportBoth = restoreUppyPlaceholders(
        t`Drag & drop files here, or [browseFiles], or import from`,
      );
      browseFiles = t`browse files`;
      browseFolders = t`browse folders`;
      dropHint = t`Drop your files here`;
    } else {
      dropPasteImportBoth = restoreUppyPlaceholders(
        t`Drag & drop files here, or [browseFiles] or [browseFolders], or import from`,
      );
      browseFiles = t`browse files`;
      browseFolders = t`browse folders`;
      dropHint = t`Drop your files or folders here`;
    }

    return {
      strings: {
        dashboardTitle: title,
        dashboardWindowTitle: t`Upload Window (Press Esc to close)`,
        dropPasteImportBoth,
        browseFiles,
        browseFolders,
        myDevice: t`My Device`,
        importFiles: t`Import from:`,
        uploading: t`Uploading`,
        upload: t`Upload`,
        retry: t`Retry`,
        cancel: t`Cancel`,
        dropHint,
        pauseUpload: t`Pause upload`,
        resumeUpload: t`Resume upload`,
        uploadComplete: t`Upload complete`,
        uploadFailed: t`Upload failed. Please try again.`,
        processingXFiles: {
          0: restoreUppyPlaceholders(t`Processing [smart_count] file`),
          1: restoreUppyPlaceholders(t`Processing [smart_count] files`),
        },
        sessionRestored: t`Your upload session was restored`,
        recoveredXFiles: {
          0: t`1 file could not be recovered. Please re-select and resume.`,
          1: restoreUppyPlaceholders(
            t`[smart_count] files could not be recovered. Please re-select and resume.`,
          ),
        },
        recoveredAllFiles: t`All files restored. You can now continue.`,
        reSelect: t`Re-select`,
        addMore: t`Add more`,
        addMoreFiles: t`Add more files`,
        editFile: t`Edit file`,
        saveChanges: t`Save changes`,
        removeFile: t`Remove file`,
        done: t`Done`,
        complete: t`Complete`,
        closeModal: t`Close`,
        copyLink: t`Copy link`,
        copyLinkToClipboardSuccess: t`Link copied to clipboard`,
        copyLinkToClipboardFallback: t`Copy the URL below`,
      },
    };
  }, [t, title, fileManagerSelectionType]);
}
