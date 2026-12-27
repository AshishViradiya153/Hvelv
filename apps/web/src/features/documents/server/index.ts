import "server-only";

export { resolvePreviewStream } from "./delivery/previewStreamConfig";
export { streamVersionInline } from "./delivery/streamVersionInline";
export {
  bumpDocumentViewCount,
  bumpDocumentLinkCount,
  bumpDocumentLinkCounts,
} from "./service/documentCounters";
export { findDocument } from "./service/documents.service";
export { addDocumentVersionCore } from "./versions/addDocumentVersion";
export { getViewDoc, type ViewDoc } from "./versions/orgDocVersion";

export {
  createDocument,
  type RoomAuditCapture,
  uniqueDisplayName,
} from "./create/createDocument";
export { queueAfterResponse } from "./versions/queueVersionProcessing";
export { validateVersionSameCategory } from "@/features/documents/shared/versions/versionUploadRules.ts";

export { addDocumentVersionV1 } from "./api-v1/versions/addVersion";
export { createDocumentV1 } from "./api-v1/create";
export { getDocumentV1 } from "./api-v1/detail";
export { downloadDocumentV1 } from "./api-v1/download";
export { restoreDocumentV1, trashDocumentV1 } from "./api-v1/lifecycle";
export { listDocumentsV1 } from "./api-v1/list";

export { updateDocumentV1 } from "./api-v1/update";
export { createUploadV1 } from "./api-v1/upload";
export { getDocumentVersionV1 } from "./api-v1/versions/versionDetail";
export { downloadVersionV1 } from "./api-v1/versions/versionDownload";
export { restoreVersionV1 } from "./api-v1/versions/versionRestore";
export { listDocumentVersionsV1 } from "./api-v1/versions";

export { UPLOAD_REPLAY_TTL } from "./uploads/startUpload";
