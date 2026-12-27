import "server-only";

export { readLinkSession, policyHash } from "./session/resolveSession";
export { clearLinkAuth } from "./utils/tokens/invalidateLinkAuth";
export { resolveViewViewer } from "./view/analytics/viewViewer";
export { groupAccessStillValid } from "./view/auth/gate/authorizeDataroomGroup";
export {
  isViewerUpload,
  bumpViewerUploadCount,
  bumpViewerUploadCounts,
} from "./view/analytics/visitCounters";
export { isLinkPreview } from "./view/links/access/linkPreviewCookie";

export { canCollectUpload, resolveUploadVisitor } from "./session";
export {
  contentKey,
  visitKeySql,
  type ViewerContentType,
} from "./view/analytics/visitLogic";

export {
  policyOk,
  viewerLinkAllowed,
  type ViewerSessionLink,
} from "./session/resolveSession";
export { isRoomSession } from "./view/analytics/visitLogic";
export { sameEmail } from "./view/auth/email/authEmail";

export { type UploadLink, type UploadVisitor } from "./session";

export {
  applySessionIdentity,
  requestClientIp,
} from "./session/resolveSession";

export {
  AGREEMENT_ACCEPT_TTL_SEC,
  type AgreementAcceptanceMetadata,
  clearAcceptanceCookie,
  createAcceptanceToken,
  setAcceptanceCookie,
} from "./utils/tokens/agreementAcceptance";
export { readVft } from "./utils/tokens/vftCookie";
export { setViewAssetCookie } from "./utils/tokens/viewAssetToken";

export {
  analyticsProofCookieName,
  proofCookieMaxAge,
  verifyAnalyticsProof,
} from "./utils/tracking/analyticsProof";
export { listAgreementPages } from "./view/agreements/listAgreementPages";

export { streamViewPreview } from "./view/analytics/viewPreviewStream";
export { authEmailVerify } from "./view/auth/email/authEmail";
export {
  authorizeAssetRequest,
  loadAvailableAssetLink,
} from "./view/auth/gate/authorizeAssetRequest";
export { authorizePublishedQa } from "./view/auth/gate/authorizePublishedQa";

export { runViewerLinkAuthFlow } from "./view/auth/gate/viewerAuthGate";
export {
  previewIntentDenied,
  resolveLinkPreviewAuth,
  resolvePreviewCookieAuth,
} from "./view/auth/tokens/resolveLinkPreviewAuth";

export { saveResponses } from "./view/customFields/saveCustomFieldResponses";
export { DocViewEntry } from "./view/entries/DocViewEntry";
export { LinkViewEntry } from "./view/entries/LinkViewEntry";
export { handleCollectAuthOnly } from "./view/flows/runs/handleCollectAuthOnly";
export { runDataroomViewFlow } from "./view/flows/runs/runDataroomViewFlow";
export { runDocumentViewFlow } from "./view/flows/runs/runDocumentViewFlow";
export {
  clearPendingPreviewCookie,
  isPlausiblePreviewToken,
  previewCookieUserIdFromRequest,
  readPendingPreviewCookie,
  setPendingPreviewCookie,
  syncPreviewCookie,
} from "./view/links/access/linkPreviewCookie";
export {
  loadEmbedLinkData,
  loadViewLinkData,
  loadViewLinkDataByDomainKey,
  viewMetadataFromLink,
} from "./view/links/access/viewLinkMeta";
export { loadDataroomViewLink } from "./view/links/loads/loadDataroomViewLink";
export { loadDocumentViewLink } from "./view/links/loads/loadDocumentViewLink";
export { loadLatestDocVersion } from "./view/links/loads/loadLatestDocVersion";
export { hiddenPublishedQuestionIds } from "./view/qa/publishedQaVisibility";

export {
  parseDataroomViewRequest,
  parseViewRequest,
} from "./view/schemas/viewRequestSchema";
export { resolveViewSessions } from "./view/sessions/resolveViewSessions";
export { buildWatermarkViewer } from "./view/watermarks/buildWatermarkViewer";
export { serveWatermarkedImage } from "./view/watermarks/serveWatermarkedImage";
