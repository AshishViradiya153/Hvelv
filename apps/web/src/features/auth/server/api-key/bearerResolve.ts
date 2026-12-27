import "server-only";

import { and, eq, inArray, type DbOrTx } from "@hvelv/db";
import { ApiKey, Member, Organization, User } from "@hvelv/db/schema";

import {
  readApiKeyEpoch,
  type BearerActorMemoEntry,
} from "@/features/auth/server/api-key/actorCache";
import { ApiError } from "@/lib/api/errors";

/** Everything the bearer memo stores, plus the epoch observed mid-resolve. */
export type BearerAuthorityResolution = Omit<
  BearerActorMemoEntry,
  "at" | "epoch"
> & { epochAtResolve: number | null };

export async function resolveBearerAuthority(
  client: DbOrTx,
  input: { secretHash: string; secretHashCandidates: string[] },
): Promise<BearerAuthorityResolution> {
  const [idRow] = await client
    .select({ id: ApiKey.id })
    .from(ApiKey)
    .where(inArray(ApiKey.keyHash, input.secretHashCandidates))
    .limit(1);
  if (!idRow) {
    throw new ApiError({
      code: "unauthorized",
      message: "Invalid API key",
    });
  }
  const epochAtResolve = await readApiKeyEpoch(idRow.id);
  const [found] = await client
    .select({
      key: ApiKey,
      organization: {
        id: Organization.id,
        name: Organization.name,
        slug: Organization.slug,
        metadata: Organization.metadata,
        timezone: Organization.timezone,
      },
      creatorEmail: User.email,
      creatorRole: Member.role,
    })
    .from(ApiKey)
    .innerJoin(Organization, eq(Organization.id, ApiKey.organizationId))
    .leftJoin(User, eq(User.id, ApiKey.actorUserId))
    .leftJoin(
      Member,
      and(
        eq(Member.userId, ApiKey.actorUserId),
        eq(Member.organizationId, ApiKey.organizationId),
      ),
    )
    .where(inArray(ApiKey.keyHash, input.secretHashCandidates))
    .limit(1);
  if (!found) {
    throw new ApiError({
      code: "unauthorized",
      message: "Invalid API key",
    });
  }
  const row = found.key;
  const creatorRole =
    row.owner === "organization"
      ? null
      : (found.creatorRole as "owner" | "admin" | "member" | null);
  // Personal keys die with their creator's membership.
  if (row.owner !== "organization" && !creatorRole) {
    throw new ApiError({
      code: "unauthorized",
      message: "Invalid API key",
    });
  }
  return {
    keyId: row.id,
    row,
    organization: found.organization,
    creatorRole,
    userEmail: found.creatorEmail ?? "",
    epochAtResolve,
  };
}
