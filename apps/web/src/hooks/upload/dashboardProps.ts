import {
  nativeFileManagerProp,
  type UppyFmSel,
} from "@/lib/utils/upload/uppyLocale";

/** Shared `<Dashboard>` config so a picker change cannot land on one surface only. */
export function dashboardProps(options: {
  fileManagerSelectionType: UppyFmSel;
}) {
  return {
    hideProgressDetails: false,
    showLinkToFileUploadResult: false,
    showRemoveButtonAfterComplete: true,
    proudlyDisplayPoweredByUppy: false,
    showSelectedFiles: true,
    showNativePhotoCameraButton: false,
    disableThumbnailGenerator: true,
    showNativeVideoCameraButton: false,
    hideUploadButton: false,
    hideRetryButton: false,
    hidePauseResumeButton: false,
    hideCancelButton: false,
    disableLocalFiles: false,
    fileManagerSelectionType: nativeFileManagerProp(
      options.fileManagerSelectionType,
    ),
  } as const;
}
