import "server-only";

import { and, eq, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { buildDispatch, type Dispatch } from "@/lib/webhooks/buildDispatch";

export type LinkLifecycleAction =
  | "created"
  | "updated"
  | "viewed"
  | "duplicated"
  | "archived"
  | "unarchived"
  | "activated"
  | "deactivated"
  | "retargeted"
  | "downloaded";

export type LinkSnapshot = {
  id: string;
  documentId: string | null;
  dataRoomId: string | null;
  linkType: string;
};

export function deriveUpdateAction(
  input: { isArchived?: boolean | undefined; isActive?: boolean | undefined },
  before: { isArchived: boolean; isActive: boolean },
): "archived" | "unarchived" | "activated" | "deactivated" | "updated" {
  if (
    input.isArchived !== undefined &&
    input.isArchived !== before.isArchived
  ) {
    return input.isArchived ? "archived" : "unarchived";
  }
  if (input.isActive !== undefined && input.isActive !== before.isActive) {
    return input.isActive ? "activated" : "deactivated";
  }
  return "updated";
}

/** Include richer snapshot fields when the caller's link row carries them. */
function pickLinkSnapshotFields(
  link: LinkSnapshot & Record<string, unknown>,
): Record<string, unknown> {
  const full = link;
  const out: Record<string, unknown> = {};
  const str = (key: string, snake: string) => {
    if (typeof full[key] === "string") out[snake] = full[key];
  };
  const bool = (key: string, snake: string) => {
    if (typeof full[key] === "boolean") out[snake] = full[key];
  };
  str("name", "name");
  bool("isActive", "is_active");
  bool("isArchived", "is_archived");
  bool("allowDownload", "allow_download");
  str("audienceType", "audience_type");
  str("groupId", "group_id");
  str("domainId", "domain_id");
  if (full["expiresAt"] instanceof Date)
    out["expires_at"] = full["expiresAt"]["toISOString"]();
  else if (typeof full["expiresAt"] === "string")
    out["expires_at"] = full["expiresAt"];
  if (typeof full["password"] === "string" && full["password"]["length"] > 0) {
    out["has_password"] = true;
  }
  return out;
}

/** Shared payload; `updatedFields` uses API field names, never DB columns. */
export async function buildLinkDispatch(args: {
  tx: DbOrTx;
  organizationId: string;
  action: LinkLifecycleAction;
  link: LinkSnapshot;
  userId?: string | null | undefined;
  updatedFields?: string[] | undefined;
  extraLinkFields?: Record<string, unknown> | undefined;
}): Promise<Dispatch | null> {
  if (args.link.documentId) {
    const placements = await args.tx
      .select({ spaceType: node.spaceType })
      .from(node)
      .where(
        and(
          eq(node.documentId, args.link.documentId),
          eq(node.nodeType, "DOCUMENT"),
          eq(node.status, "active"),
        ),
      );
    const hasPersonal = placements.some(
      (placement) => placement.spaceType === "PERSONAL",
    );
    const hasShared = placements.some(
      (placement) => placement.spaceType !== "PERSONAL",
    );
    if (hasPersonal && !hasShared) return null;
  }
  return buildDispatch({
    tx: args.tx,
    organizationId: args.organizationId,
    operation: { object: "link", action: args.action },
    payload: {
      organization_id: args.organizationId,
      link: {
        id: args.link.id,
        document_id: args.link.documentId,
        dataroom_id: args.link.dataRoomId,
        link_type: args.link.linkType,
        ...pickLinkSnapshotFields(args.link),
        ...(args.extraLinkFields ?? {}),
      },
    },
    userId: args.userId,
    updatedFields: args.updatedFields,
  });
}
