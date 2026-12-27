import type { ApiKey } from "@hvelv/db/schema";

type DbApiKey = typeof ApiKey.$inferSelect;

export type ApiKeyPublicRow = Pick<
  DbApiKey,
  | "id"
  | "organizationId"
  | "name"
  | "keyPrefix"
  | "dataroomIds"
  | "linkIds"
  | "owner"
  | "expiresAt"
  | "lastUsedAt"
  | "ipAllowlist"
  | "createdAt"
  | "updatedAt"
>;

/** Keys act as ADMIN; personal keys are capped by creator role at request time. */
export function toApiKey(row: ApiKeyPublicRow) {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    keyPrefix: row.keyPrefix,
    role: "admin" as const,
    dataroomIds: row.dataroomIds,
    linkIds: row.linkIds,
    owner: row.owner,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    ipAllowlist: row.ipAllowlist,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
