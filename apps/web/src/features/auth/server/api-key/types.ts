import "server-only";

import type { MemberRole } from "@hvelv/db";
import type {
  DataroomId,
  LinkId,
  OrganizationId,
  SessionId,
  UserId,
} from "@hvelv/shared/lib/ids";

import type { Organization } from "@/lib/api/context";

/** Key-scoped org context. Narrowing + creator email ride along. */
export type ApiKeyContext = {
  type: "apiKey";
  userId: UserId;
  userEmail: string;
  sessionId: SessionId;
  /** Session-transport only (freshness step-up checks); absent for Bearer. */
  sessionCreatedAt?: Date | undefined;
  organizationId: OrganizationId;
  organization: Organization;
  /** Effective role (owner/admin/member); for personal keys intersected with creator's live role. */
  role: MemberRole;
  /** Real key id on Bearer transport; undefined on session transport (never a sentinel). */
  apiKeyId?: string | undefined;
  /** How the principal authenticated: dashboard session vs Bearer key. */
  transport: "session" | "bearer";
  /** Null = all datarooms; set = narrowed key. SQL-facing list. */
  dataroomIds: DataroomId[] | null;
  /** Null = all links; set = narrowed key. SQL-facing list. */
  linkIds: LinkId[] | null;
  /** O(1) membership for scope checks, derived once from the lists. */
  dataroomIdSet: ReadonlySet<DataroomId> | null;
  linkIdSet: ReadonlySet<LinkId> | null;
};
