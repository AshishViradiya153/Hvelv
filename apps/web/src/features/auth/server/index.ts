import "server-only";

export {
  actorFromApiKey,
  assertListDataroomScope,
  assertNotLinkScoped,
  assertOrgScoped,
  dataroomAllowed,
  linkAllowed,
  assertDataroomAllowed,
  type ApiActor,
} from "./api-key/actor";
export { type ApiKeyContext } from "./api-key/types";
export {
  type ActionOutcome,
  type OrgActionContext,
} from "./flows/actionMiddleware";
export {
  getSessionIfCookie,
  getServerSession,
} from "./session/core/getSessionServer";
export { hashToken } from "./utils/signing";
export { getMemberRole as getActorRoleForUser } from "@/lib/api/roleHolders";
export { prepLinkPwd } from "./utils/password";

export {
  isEmailMatched,
  newId,
} from "@/features/auth/shared/utils/authUtils.ts";

export { getSessionByHeaders } from "./session/core/getSessionByHeaders";

export { invalidateOrgMembers } from "./session/gateway/membershipCache";

export { appDigest, scopedSecret } from "./utils/signing";
export { verifyLinkPwd } from "./utils/password";

export { withGateway } from "./api-key/gateway";
export {
  createKey,
  deleteKey,
  getKey,
  listKeys,
  patchKey,
} from "./api-key/management";
export { auth } from "./core/auth";

export { auth as authFromCore } from "./core/authInstance";

export { rejectCrossSiteRequest } from "./session/cookies/csrfProtection";
export {
  cookieStoreFromHeader,
  hasSessionCookie,
} from "./session/cookies/sessionCookie";
export { requireSession } from "./session/core/getSessionServer";

export { withAuth } from "./session/gateway";
export { proxyRoute } from "./session/gateway/proxyAuth";
