export { type ViewerGroup } from "./hooks/access/useGroups";
export { default as useGroups } from "./hooks/access/useGroups";

export { type Invitation } from "./hooks/invitations/useInvitations";

export { useInviteContext } from "./hooks/invitations/useInviteContext";

export {
  useInviteTemplates,
  useInviteTemplate,
} from "./hooks/invitations/useInviteTemplates";

export { FileRequestsClient } from "./components/file-requests/FileRequestsClient";
export { ContactsClient } from "./components/contacts/ContactsClient";
export {
  InviteTab,
  SendInviteDialog,
  TemplatePreview,
} from "./components/invitations";
export { AccessListValidation } from "./components/invitations/components/AccessListValidation";
export { PermissionRowSkeleton } from "./components/doc-perms/components/PermissionRowSkeleton";
export { PermsTab } from "./components/doc-perms/components/PermsTab";

export { applyPermissionUpdate } from "./shared/permissions/permTree";
export { buildTree } from "./shared/permissions/permTree";
export { collectPermissionChanges } from "./shared/permissions/permTree";
export { findItemAndParents } from "./shared/permissions/permTree";
export { togglesToPerms } from "./shared/permissions/permToggles";
export {
  hasDualUpdateModes,
  isDataroomViewerUpload,
  isUploadCapable,
  normalizeManagePerms,
  normalizeUploadManagePerms,
  requiresVerifiedEmail,
  resolveManageEmail,
  type ManagePerm,
} from "./shared/file-requests/permissions/managePerms";
export { normalizeFolderId } from "./shared/file-requests/destination/targets/fileRequestDestination";
export { toInviteContext } from "./shared/invitations/shared";
export { stripViewAuthParams } from "./shared/invitations/client/inviteUrlClient";
export { inviteTemplatesPath } from "./shared/invitations/apiPaths";

export { default as useGroup } from "./hooks/access/useGroup";
export { useGroupActions } from "./hooks/access/useGroupActions";
export { default as useIncomingInvitesCount } from "./hooks/invitations/useIncomingInvitesCount";
export { default as useInviteSettings } from "./hooks/invitations/useInviteSettings";
export { default as useLinkPermissions } from "./hooks/access/useLinkPermissions";
export { default as useGroupPermissions } from "./hooks/access/useGroupPermissions";
export { default as useInvitations } from "./hooks/invitations/useInvitations";
export { TemplateVarsHint } from "./components/invitations/TemplateVarsHint";
export {
  clampName,
  fileBase,
  fileExt,
  FOLDER_NAME_MAX,
  resolveName,
} from "./shared/file-requests/destination/folders/fileName";
export {
  DATAROOM_FOLDER_ROOT,
  folderDisplayLabels,
  type FolderLabelRow,
} from "./shared/file-requests/destination/folders/folderLabels";
export {
  uploadParentId,
  VIEWER_UPLOADS_PER_PAGE,
} from "./shared/file-requests/destination/folders/viewerFolderScope";
export {
  coerceRoomFolderSelection,
  destRoomId,
  fileRequestDestFromLink,
  type FileRequestDestinationMode,
  needsFileRequestDataRoom,
  roomFolderIdFromPicker,
  toFileRequestDestination,
} from "./shared/file-requests/destination/targets/fileRequestDestination";
export {
  hasManagePerm,
  manageCapabilities,
  manageUpdateMode,
  permissionsFromFlags,
  type UpdateMode,
} from "./shared/file-requests/permissions/managePerms";
export {
  createViewerFolder,
  deleteMyUpload,
  deleteViewerFolder,
  fetchMyUploads,
  fetchViewerFolders,
  moveMyUpload,
  type MyUploadRow,
  type MyUploadsQuery,
  renameMyUpload,
  renameViewerFolder,
  type ViewerFolderRow,
} from "./shared/file-requests/uploads/myUploads";
export { useFileRequestMessages } from "./shared/file-requests/uploads/useMessages";
export {
  clearFiles,
  clearUpdateMeta,
  createUppy,
  destroyUppy,
  fileImpliesFolder,
  firstFailedUploadMessage,
  flushUploadBatchWithRetry,
  stampBoardItemId,
  stampTargetParentId,
  stampUpdateMeta,
  stampUploadBatchId,
  uploadBatchIdFromFiles,
} from "./shared/file-requests/uploads/viewerUppy";
export {
  linkTypeLabel,
  MSG_MAX_LEN,
  SUBJECT_PLACEHOLDER,
} from "./shared/invitations/shared";
export {
  type Example,
  examples,
  LINK_TYPES,
} from "./shared/invitations/templates/template";
export {
  applyLeanPresetCreated,
  applyLeanPresetUpdated,
  deletePresetOptimistic,
  deletePresetsOptimistic,
  type LinkPreset,
  presetsCatalogStore,
  setDefaultPresetOptimistic,
  unsetDefaultPreset,
} from "./shared/presets";

export { type LinkPermissions } from "./hooks/access/useLinkPermissions";
export {
  type MyUploadsTableQuery,
  type ViewerQuota,
} from "./shared/file-requests/uploads/myUploads";
export { type InviteContext } from "./shared/invitations/shared";
export {
  type DocumentWithPermission,
  type FileOrFolder,
  type FolderWithPermission,
  type ItemPermission,
} from "./shared/permissions/permTree";
export { type LinkPreset as LinkPresetFromPresets } from "./shared/presets/presetsCatalog";

export { ContactDetailClient } from "./components/contacts/detail/ContactDetailClient";
export {
  nestedFolderOk,
  VIEWER_UPLOADS_MAX_PER_PAGE,
} from "./shared/file-requests/destination/folders/viewerFolderScope";
export {
  isPublicId,
  parseParentInput,
} from "./shared/file-requests/destination/targets/fileRequestDestination";
export { normalizeUploadFolderFlag } from "./shared/file-requests/permissions/managePerms";
export { MY_UPLOADS_Q_MAX } from "./shared/file-requests/uploads/myUploads";
export {
  canRemind,
  canRevoke,
  canSendReminder,
  isStaleSending,
  PENDING_STATUSES,
} from "./shared/invitations/shared";
export { parsePermsPage } from "./shared/permissions/permsParams";
