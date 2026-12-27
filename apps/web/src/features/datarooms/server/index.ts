import "server-only";

export {
  groupItemsByDepth,
  sortFoldersByDepth,
  foldersWithParents,
  type DepthSortableFolder,
} from "./access/dataroomBulkHelpers";
export { roomDocumentWhere } from "./access/docMembershipWhere";
export { filterAccessibleRoomIds } from "./access/filterAccessibleRoomIds";
export {
  trashOrphanRoomDocs,
  reactivatePlacedDocs,
} from "./access/roomOnlyDocs";
export { findDataroom } from "./datarooms.service";
export { fetchDataroomPreview } from "./preview/fetchPreview";
export { ARCHIVED_DATAROOM_ERROR } from "./rooms/orgAccess";
export { lockWritableRoomTx } from "./rooms/roomLocks";
export { dataroomWritableError } from "./rooms/orgAccess";
export { getAccess } from "./queries/access";
export { getTasksSummary } from "./queries/roomTasks";
export { loadUploadTarget } from "./requests/checklistUpload";
export {
  linkSectionIds,
  linkHasSection,
  setLinkSections,
} from "./requests/linkSections";
export {
  createSubmission,
  reopenSubmission,
  submissionForDocument,
} from "./requests/submissions";
export { guardViewerLink } from "./rooms/archiveGate";
export {
  createDataroomSession,
  getDataroomSession,
  updateDataroomSession,
  setDataroomSessionCookie,
  DATAROOM_SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  type DataroomSession,
} from "./rooms/session";
export { loadRoomView, loadDeepLinkRoomSessionView } from "./rooms/roomViews";
export { findDataroomUploadPolicy, type RoomActor } from "./rooms/orgAccess";
export { serializeDataroom } from "./preview/serializeDataroom";
export { isDocumentActiveInRoom } from "./rooms/documentMembership";

export {
  type DataroomNewContentPolicy,
  roomNewContentPolicyEnum,
} from "./rooms/newContentPolicy";
export { dataroomAccessErrors } from "./rooms/orgAccess";
export { resolveRoomSessionViewId } from "./rooms/roomViews";

export {
  type DataroomPreview,
  type DataroomPreviewDocument,
  type DataroomPreviewFolder,
  type DataroomPreviewSection,
  type DataroomView,
} from "./types";

export { createDataroomV1 } from "./api-v1/create";
export { archiveDataroomV1 } from "./api-v1/delete";
export { getDataroomV1 } from "./api-v1/detail";
export { listDataroomsV1 } from "./api-v1/list";

export { updateDataroomV1 } from "./api-v1/update";
export * as datarooms from "./datarooms.service";
