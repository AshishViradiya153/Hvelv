"use client";

import { useMemo } from "react";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

export function useFileRequestMessages() {
  const { t, i18n } = useLingui();

  return useMemo(
    () => ({
      uploadTitle: t`Upload content`,
      uploadDialogDescription: t`Select files to upload.`,
      loadingUploader: t`Loading uploader…`,
      preparingUpload: t`Preparing upload…`,
      preparingUploadDetail: t`Verifying your access. Upload will be available in a moment.`,
      uploadNeedAuth: t`Verify your email on this page before uploading.`,
      uploadExpired: t`Your upload session expired. Refresh the page and verify your email again.`,
      uploadPreviewOff: t`Upload is disabled in link preview.`,
      uploadFailedFallback: t`One or more uploads failed.`,
      uploadNotifyFailed: t`Files uploaded, but the owner notification could not be sent.`,
      upload: t`Upload`,
      uploadFiles: t`Upload files`,
      uploadFilesOrFolders: t`Upload files or folders`,
      uploadDocuments: t`Upload documents`,
      uploadToOrg: (name: string) => t`Upload to ${name}`,
      addMore: t`Add more`,
      doNotCloseTab: t`Do not close this tab while uploading.`,
      doNotCloseTabDetail: t`Closing or refreshing may interrupt the upload.`,
      documents: t`Documents`,
      folders: t`Folders`,
      noFilesYet: t`No files yet.`,
      noFoldersYet: t`No folders yet.`,
      oneFile: t`1 file`,
      filesCount: (count: number) => t`${count} files`,
      untitled: t`Untitled`,
      dragDropFiles: t`Drag and drop files anywhere, or click Upload in the header`,
      dragDropFilesOrFolders: t`Drag and drop files or folders anywhere, or click Upload in the header`,
      fileCategoryLabels: {
        pdf: t`PDF`,
        sheet: t`Spreadsheet`,
        docs: t`Word`,
        slides: t`Presentation`,
        cad: t`CAD`,
        image: t`Image`,
        zip: t`Archive`,
        video: t`Video`,
        audio: t`Audio`,
        map: t`Map`,
        email: t`Email`,
        notion: t`Notion`,
      },
      uploadRestrictionToast: {
        title: t`This upload isn't allowed`,
        descriptionWithDetail: (detail: string) => detail,
        descriptionEmpty: t`This file type or size is not supported.`,
      },
      fileBlocked: {
        singleTitle: t`This file type is not allowed`,
        batchTitle: (count: number) =>
          t`${count} files were removed - file type not allowed`,
        batchDescription: t`Other files will continue uploading.`,
      },
      folderDisabledToast: {
        title: t`Folder uploads aren't enabled for this link`,
        description: t`Add individual files only, or ask the sender to turn on folder upload for this collect link.`,
      },
      dataroomTabCloseReminder: t`Do not close or refresh this browser tab until uploads finish. Leaving now may interrupt your uploads.`,
      uploadSuccessToast: (count: number) =>
        count === 1 ? t`Uploaded 1 file` : t`Uploaded ${count} files`,
      uploadPartialSuccessToast: (saved: number, failed: number) =>
        `${i18n._(plural(saved, { one: "# file uploaded", other: "# files uploaded" }))} ${i18n._(plural(failed, { one: "# could not be saved", other: "# could not be saved" }))}`,
      uploadedContent: t`Uploaded content`,
      uploadContentTitle: t`Upload Content`,
      items: t`Items`,
      type: t`Type`,
      size: t`Size`,
      noFolders: t`No folders`,
      noFoldersInFolder: t`This folder doesn’t contain any subfolders.`,
      noDocuments: t`No documents`,
      noDocumentsInFolder: t`This folder doesn’t contain any documents.`,
    }),
    [t, i18n],
  );
}
