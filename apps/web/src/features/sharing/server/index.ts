import "server-only";

export {
  createCollectSession,
  getCollectSession,
  updateCollectSession,
  setCollectSessionCookie,
  type CollectSession,
  COLLECT_SESSION_COOKIE,
} from "./file-requests/sessions/session";
export { markViewed } from "./invitations/recipients/markViewed";
export {
  isInviteProof,
  inviteSkipsOtp,
} from "./invitations/tokens/inviteProof";
export { withInviteParams } from "./invitations/tokens/withInviteParams";
export { resolveTreeVisibility } from "./permissions/linkDownloadPerms";
export {
  writeNodePermissions,
  loadDocEnforcementFlags,
} from "./permissions/nodePermWrite";
export {
  publishPendingUpload,
  resolveLinkNewContentPolicy,
  seedPendingHidesForLink,
  seedPendingHidesForLinks,
  syncNewContentLinkPerms,
} from "./permissions/syncNewLinkPerms";

export { resolveEffectivePerms } from "./permissions/effectivePerms";
export {
  groupAccessStillValid,
  loadGroupAccessRow,
  materializeAllowListMembership,
  type DataroomGroupAccess,
} from "./permissions/groupAdmission";

export { resolveNodePerm } from "./permissions/effectivePerm";
export { aggregateNodePerms } from "./permissions/effectivePerms";

export { type OrgInviteSettings } from "./queries/invitations/getInviteSettings";

export { createGroupV1 } from "./groups/api-v1/create";
export { deleteGroupV1 } from "./groups/api-v1/delete";
export { getGroupV1 } from "./groups/api-v1/detail";
export { listGroupsV1 } from "./groups/api-v1/list";
export {
  addGroupMemberV1,
  listGroupMembersV1,
  removeGroupMemberV1,
} from "./groups/api-v1/members";

export { updateGroupV1 } from "./groups/api-v1/update";

export * as groups from "./groups/groups.service";

export { createInvitationV1 } from "./invitations/api-v1/create";

export { processResendWebhook } from "./invitations/email/bounceHandler";

export { getLinkPermissionsV1 } from "./permissions/api-v1/get";

export { updateLinkPermissionsV1 } from "./permissions/api-v1/update";
