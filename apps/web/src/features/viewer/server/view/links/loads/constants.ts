import "server-only";

/** Column projection every viewer doc-version loader selects; keep in sync
 *  with ViewDocVersion. */
export const VIEW_DOC_VERSION_COLUMNS = {
  id: true,
  type: true,
  contentType: true,
  storageType: true,
  originalFilePath: true,
  originalFileName: true,
  transcodedFilePath: true,
  convertedPdfPath: true,
  externalUri: true,
  hasPages: true,
  pageCount: true,
  fileSize: true,
  processingStatus: true,
  versionNumber: true,
  bucket: true,
  region: true,
  provider: true,
  endpoint: true,
  credentialId: true,
  keyPrefix: true,
  forcePathStyle: true,
} as const;
