import "server-only";

import type { MemberRole } from "@hvelv/db";
import type {
  DataroomId,
  LinkId,
  OrganizationId,
  SessionId,
  UserId,
} from "@hvelv/shared/lib/ids";

type Organization = {
  id: OrganizationId;
  name: string;
  slug: string;
  metadata: string | null;
  timezone: string | null;
};

export type { Organization };

export type SessionOrganizationContext = {
  type: "session";
  userId: UserId;
  sessionId: SessionId;
  /** Session creation time for step-up (freshness) checks; absent on Bearer contexts. */
  sessionCreatedAt?: Date | undefined;
  userEmail: string;
  organizationId: OrganizationId;
  organization: Organization;
  role: MemberRole;
  /** Set only on Bearer contexts with narrowed keys. */
  dataroomIds?: DataroomId[] | null | undefined;
  linkIds?: LinkId[] | null | undefined;
  apiKeyId?: string | undefined;
};

export type OrganizationContext = SessionOrganizationContext;

export type RoomAccessContext = OrganizationContext & {
  dataroom: import("@/features/content/server/queries/rooms/room").RoomRecord;
};
export type DocumentAccessRecord = {
  id: string;
  name: string;
  ownerId: string | null;
  isAgreement: boolean;
  isArchived: boolean;
};

export type DocumentAccessContext = OrganizationContext & {
  document: DocumentAccessRecord;
};

export type UserSessionContext = {
  type: "user";
  userId: UserId;
  userEmail: string;
  userName: string;
};
