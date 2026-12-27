import "server-only";

/** SSR-safe slice of a per-link viewer session. */
export type SessionSummary = {
  sessionId: string;
  email?: string | undefined;
  viewId?: string | undefined;
  viewerId?: string | undefined;
};

export type SessionRecord = SessionSummary & {
  linkId: string;
  ipAddress: string;
  organizationId: string;
  dataRoomId?: string | undefined;
};

export { canCollectUpload } from "./uploadVisitor";
export type { UploadLink, UploadVisitor } from "./uploadVisitor";
export { resolveUploadVisitor } from "./resolveUploadVisitor";
