import "server-only";

import type { MemberRole } from "@hvelv/db";
import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";

/** The actor fields every contacts export handler needs. */
export interface ContactsExportArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
  organizationTimezone: string | null;
}

export function bearerContactsArgs(context: ApiKeyContext): ContactsExportArgs {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return {
    organizationId: context.organizationId,
    userId: asUserId(actor.userId),
    role: actor.role,
    organizationTimezone: context.organization.timezone,
  };
}
