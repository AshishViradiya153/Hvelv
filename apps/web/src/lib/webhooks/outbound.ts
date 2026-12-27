import "server-only";

import { HVELV_API_VERSION } from "@hvelv/shared/application";

/** Standard Webhooks payload shape; the delivery id is the `webhook-id` header. */
export type OutboundPayload = {
  /** Alias of eventId (plan envelope). */
  id: string;
  type: string;
  eventId: string;
  /** When the change happened (not when this delivery was sent). */
  timestamp: string;
  /** Alias of timestamp (plan envelope). */
  occurredAt: string;
  apiVersion: string;
  organization: { id: string; slug: string; name: string };
  actor: { type: "USER" | "API_KEY"; id: string } | null;
  organizationId: string;
  webhookId: string;
  data: Record<string, unknown>;
  workspace?: { slug: string; name: string } | undefined;
  userId?: string | undefined;
  updatedFields?: string[] | undefined;
};

const camel = (key: string) =>
  key.replace(/_([a-z0-9])/g, (_, char: string) => char.toUpperCase());

/** Stored records are snake_case; the wire is camelCase like the v1 API. */
function camelizeKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camelizeKeys);
  if (value === null || typeof value !== "object" || value instanceof Date) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      camel(key),
      camelizeKeys(inner),
    ]),
  );
}

export function buildOutbound(args: {
  organizationId: string;
  webhookId: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  record: Record<string, unknown>;
  workspace?: { slug: string; name: string } | undefined;
  userId?: string | null | undefined;
  updatedFields?: string[] | undefined;
  apiVersion?: string | undefined;
  organization: { slug: string; name: string };
  actor?: { type: "USER" | "API_KEY"; id: string } | null | undefined;
}): OutboundPayload {
  // Already top-level.
  const { organization_id: _orgId, ...record } = args.record;
  return {
    id: args.eventId,
    type: args.eventName,
    eventId: args.eventId,
    timestamp: args.eventDate,
    occurredAt: args.eventDate,
    apiVersion: args.apiVersion ?? HVELV_API_VERSION,
    organization: {
      id: args.organizationId,
      slug: args.organization.slug,
      name: args.organization.name,
    },
    actor: args.actor ?? null,
    organizationId: args.organizationId,
    webhookId: args.webhookId,
    data: camelizeKeys(record) as Record<string, unknown>,
    ...(args.workspace ? { workspace: args.workspace } : {}),
    ...(args.userId ? { userId: args.userId } : {}),
    ...(args.updatedFields?.length
      ? { updatedFields: args.updatedFields }
      : {}),
  };
}
