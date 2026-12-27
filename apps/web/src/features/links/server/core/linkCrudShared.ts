import "server-only";

import { eq, isNull, ne, sql, type DbOrTx } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import {
  ARCHIVED_DATAROOM_ERROR,
  type RoomActor,
} from "@/features/datarooms/server";
import { normalizeFolderId } from "@/features/sharing";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";

export class DuplicateLinkKeyError extends Error {
  constructor(key: string) {
    super(`Link already exists with this key: ${key}`);
    this.name = "DuplicateLinkKeyError";
  }
}
// Fail closed: an unparsable expiry must never reach the driver (500) or
// persist as Invalid Date, which poisons every comparison touching it.
export function parseLinkExpiry(
  expiresAt: string | null | undefined,
): Date | null {
  if (!expiresAt) return null;
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid expiration date.",
    });
  }
  if (date.getTime() <= Date.now()) {
    throw new ApiError({
      code: "bad_request",
      message: "Expiration date must be in the future.",
    });
  }
  return date;
}
/** NULLs are distinct, so the unique index misses the default domain; a lock makes check+write atomic. */
export function linkKeyLockKey(domainId: string | null, key: string): string {
  // NFC-folded: composed/decomposed spellings must take the same lock.
  return `link-key:${domainId ?? "default"}:${key.normalize("NFC").toLowerCase()}`;
}

/** Domain-aware key uniqueness, case-insensitive: slugs share one /view/<slug> namespace,
 * so `Acme`/`acme` must not coexist though the DB index is case-sensitive. */
export function linkKeyConflictWhere(
  t: typeof Link,
  key: string,
  finalDomainId: string | null,
  excludeLinkId?: string,
) {
  const conditions = [
    // NFC-folded both sides: legacy decomposed rows collide with new
    // composed input instead of slipping past the probe.
    sql`lower(normalize(${t.key}, NFC)) = ${key.normalize("NFC").toLowerCase()}`,
    finalDomainId ? eq(t.domainId, finalDomainId) : isNull(t.domainId),
  ];
  if (excludeLinkId) {
    conditions.push(ne(t.id, excludeLinkId));
  }
  return andAll(...conditions);
}
export type LinkCrudError =
  | {
      code: "invalid_key_format";
    }
  | {
      code: "reserved_path";
      key: string;
    }
  | {
      code: "reserved_key";
      key: string;
    }
  | {
      code: "link_already_exists";
      key: string;
    }
  | {
      code: "domain_not_found_or_unverified";
    }
  | {
      code: "link_not_found";
    }
  | {
      code: "group_not_found";
    }
  | {
      code: "group_room_mismatch";
    }
  | {
      code: "group_archived";
    }
  | {
      code: "collect_room_not_found";
    }
  | {
      /** The link's room is not in this org, or the member is excluded. */
      code: "room_not_found";
    }
  | {
      code: "collect_folder_not_found";
    }
  | {
      code: "collect_folder_not_in_room";
    }
  | {
      code: "collect_destination_both";
    }
  | {
      code: "collect_room_required";
    }
  | {
      code: "validation_failed";
      message: string;
    }
  | {
      code: "bad_request";
      message: string;
    }
  | {
      code: "forbidden";
      message: string;
    }
  | {
      code: "failed";
    }
  | {
      code: "plan_feature_unavailable";
      message: string;
    };
export interface CollectDestination {
  dataRoomId: string | null;
  nodeId: string | null;
  roomNodeId: string | null;
}
export type LinkCrudOutcome<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      error: LinkCrudError;
    };
export async function activeRoomFolderInTx(
  tx: DbOrTx,
  folderId: string,
  dataRoomId: string,
) {
  return tx.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, folderId),
          eq(t.dataRoomId, dataRoomId),
          eq(t.spaceType, "DATAROOM"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
}
/** An org group may attach to org and room links; a room group may attach only to links in that same room. */
export async function assertGroupRoomCompatible(
  tx: DbOrTx,
  organizationId: string,
  groupId: string | null | undefined,
  linkDataRoomId: string | null | undefined,
): Promise<
  | {
      ok: true;
    }
  | {
      ok: false;
      error: LinkCrudError;
    }
> {
  const trimmedGroupId = groupId?.trim() || null;
  if (!trimmedGroupId) return { ok: true };
  const group = await tx.query.ViewerGroup.findFirst({
    columns: { id: true, dataRoomId: true, archivedAt: true },
    where: { id: trimmedGroupId, organizationId },
  });
  if (!group) return { ok: false, error: { code: "group_not_found" } };
  if (group.archivedAt) return { ok: false, error: { code: "group_archived" } };
  const roomId = linkDataRoomId?.trim() || null;
  if (group.dataRoomId && group.dataRoomId !== roomId) {
    return { ok: false, error: { code: "group_room_mismatch" } };
  }
  return { ok: true };
}
/** Excluded members cannot create, change or copy a room's links (`null` = trusted). */
export async function roomHiddenFromActor(
  dataRoomId: string,
  actor: RoomActor,
): Promise<boolean> {
  return actor !== null && !(await roomVisibleToActor(dataRoomId, actor));
}

export async function assertDestination(
  tx: DbOrTx,
  organizationId: string,
  actor: RoomActor,
  raw: {
    dataRoomId: string | null;
    nodeId: string | null;
    roomNodeId: string | null;
  },
  /** Dataroom-scoped API key: the destination must stay inside its rooms. */
  allowedDataRoomIds?: readonly string[] | null | undefined,
): Promise<
  | {
      ok: true;
      dest: CollectDestination;
    }
  | {
      ok: false;
      error: LinkCrudError;
    }
> {
  const dataRoomId = raw.dataRoomId?.trim() || null;
  const nodeId = normalizeFolderId(raw.nodeId);
  const roomNodeId = normalizeFolderId(raw.roomNodeId);
  if (
    allowedDataRoomIds &&
    (!dataRoomId || !allowedDataRoomIds.includes(dataRoomId))
  ) {
    return { ok: false, error: { code: "collect_room_not_found" } };
  }
  if (dataRoomId && nodeId) {
    return { ok: false, error: { code: "collect_destination_both" } };
  }
  if (roomNodeId && !dataRoomId) {
    return { ok: false, error: { code: "collect_room_required" } };
  }
  if (dataRoomId) {
    const room = await tx.query.dataRoom.findFirst({
      columns: { id: true, isArchived: true },
      where: { id: dataRoomId, organizationId },
    });
    if (!room || (await roomHiddenFromActor(room.id, actor))) {
      return { ok: false, error: { code: "collect_room_not_found" } };
    }
    if (room.isArchived) {
      return {
        ok: false,
        error: { code: "bad_request", message: ARCHIVED_DATAROOM_ERROR },
      };
    }
    if (roomNodeId) {
      const folder = await activeRoomFolderInTx(tx, roomNodeId, dataRoomId);
      if (!folder)
        return { ok: false, error: { code: "collect_folder_not_in_room" } };
    }
    return { ok: true, dest: { dataRoomId, nodeId: null, roomNodeId } };
  }
  if (nodeId) {
    const folder = await tx.query.node.findFirst({
      columns: { id: true, ownerId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, nodeId),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    // otherwise external files land (attributed) in a colleague's folder.
    if (!folder)
      return { ok: false, error: { code: "collect_folder_not_found" } };
  }
  return { ok: true, dest: { dataRoomId: null, nodeId, roomNodeId: null } };
}

export function linkCrudApiError(
  error: LinkCrudError,
  fallback: string,
): ApiError {
  switch (error.code) {
    case "group_not_found":
      return new ApiError({ code: "not_found", message: "Group not found" });
    case "group_room_mismatch":
      return new ApiError({
        code: "bad_request",
        message: "Group does not belong to this data room",
      });
    case "group_archived":
      return new ApiError({
        code: "bad_request",
        message: "Archived groups cannot be assigned to links.",
      });
    case "link_already_exists":
      return new ApiError({ code: "conflict", message: "Link already exists" });
    case "room_not_found":
    case "collect_room_not_found":
      return new ApiError({
        code: "not_found",
        message: "Data room not found",
      });
    case "link_not_found":
      return new ApiError({ code: "not_found", message: "Link not found" });
    case "domain_not_found_or_unverified":
      return new ApiError({
        code: "not_found",
        message: "Domain not found or unverified",
      });
    case "collect_folder_not_found":
      return new ApiError({ code: "not_found", message: "Folder not found" });
    case "collect_folder_not_in_room":
      return new ApiError({
        code: "not_found",
        message: "Folder not found in the selected data room",
      });
    case "collect_destination_both":
      return new ApiError({
        code: "bad_request",
        message: "Collect link cannot target a room and a library folder",
      });
    case "collect_room_required":
      return new ApiError({
        code: "bad_request",
        message: "A data room is required for this folder",
      });
    case "reserved_path":
      return new ApiError({
        code: "unprocessable_entity",
        message: `Reserved path: ${error.key}`,
      });
    case "reserved_key":
      return new ApiError({
        code: "unprocessable_entity",
        message: `Reserved key: ${error.key}`,
      });
    case "invalid_key_format":
      return new ApiError({
        code: "unprocessable_entity",
        message: "Invalid key format",
      });
    case "validation_failed":
    case "plan_feature_unavailable":
      return new ApiError({
        code: "unprocessable_entity",
        message: error.message,
      });
    case "bad_request":
      return new ApiError({ code: "bad_request", message: error.message });
    case "forbidden":
      return new ApiError({ code: "forbidden", message: error.message });
    case "failed":
      return new ApiError({
        code: "internal_server_error",
        message: fallback,
      });
    default: {
      const unmapped: never = error;
      void unmapped;
      return new ApiError({ code: "bad_request", message: fallback });
    }
  }
}

export async function verifiedDomainIdTx(
  tx: DbOrTx,
  organizationId: string,
  domainId: string | null | undefined,
): Promise<string | null> {
  if (!domainId) return null;
  const row = await tx.query.Domain.findFirst({
    columns: { id: true },
    where: {
      id: domainId,
      organizationId,
      verified: true,
      archived: false,
    },
  });
  return row?.id ?? null;
}

type DbLink = (typeof Link)["$inferSelect"];

/** Snapshot fields compared for the audit `updatedFields` list. */
export type LinkFieldSnapshot = Pick<
  DbLink,
  | "agreementDocumentId"
  | "allowDownload"
  | "allowList"
  | "audienceType"
  | "brandKitId"
  | "dataRoomId"
  | "denyList"
  | "description"
  | "disableFastForward"
  | "disablePlaybackSpeedChange"
  | "documentId"
  | "domainId"
  | "emailAuthenticated"
  | "emailProtected"
  | "enableAgreement"
  | "enableAllowList"
  | "enableCustomMetaTag"
  | "enableDenyList"
  | "enableIndexFile"
  | "enableNotification"
  | "enableScreenFencing"
  | "enableScreenshotProtection"
  | "enableSearch"
  | "enableWatermark"
  | "expiresAt"
  | "fileRequestDataRoomNodeId"
  | "fileRequestNodeId"
  | "groupId"
  | "isActive"
  | "isArchived"
  | "key"
  | "linkType"
  | "metaDescription"
  | "metaFavicon"
  | "metaImage"
  | "metaTitle"
  | "name"
  | "password"
  | "pauseWhenMuted"
  | "viewerFolderUploadEnabled"
  | "viewerManagePermissions"
  | "viewerUploadEnabled"
  | "watermarkConfigId"
  | "watermarkConfigJson"
>;

/** Pure field diff for link update auditing: structural (JSON) equality
 * for arrays/jsonb; input-only flags (tags/customFields/sections/policy)
 * count as touched when submitted. */
export function diffUpdatedLinkFields(
  existing: LinkFieldSnapshot,
  link: LinkFieldSnapshot,
  input: {
    tagIds?: unknown;
    customFieldsEnabled?: unknown;
    customFields?: unknown;
    boardSectionIds?: unknown;
    dataroomNewContentPermissionPolicy?: unknown;
  },
): string[] {
  const updatedFields: string[] = [];
  // Structural equality for arrays and jsonb columns. Both sides come from
  // DB reads, so key order is storage-normalized.
  const sameJson = (a: unknown, b: unknown) =>
    JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (existing.name !== link.name) updatedFields.push("name");
  if ((existing.description ?? null) !== (link.description ?? null)) {
    updatedFields.push("description");
  }
  if (existing.key !== link.key) updatedFields.push("key");
  if (existing.allowDownload !== link.allowDownload) {
    updatedFields.push("allowDownload");
  }
  if (
    (existing.expiresAt?.getTime() ?? null) !==
    (link.expiresAt?.getTime() ?? null)
  ) {
    updatedFields.push("expiresAt");
  }
  if (existing.enableAgreement !== link.enableAgreement) {
    updatedFields.push("enableAgreement");
  }
  if (existing.emailProtected !== link.emailProtected) {
    updatedFields.push("emailProtected");
  }
  if (existing.enableNotification !== link.enableNotification) {
    updatedFields.push("enableNotification");
  }
  if (existing.enableScreenshotProtection !== link.enableScreenshotProtection) {
    updatedFields.push("enableScreenshotProtection");
  }
  if (existing.enableScreenFencing !== link.enableScreenFencing) {
    updatedFields.push("enableScreenFencing");
  }
  if (existing.enableSearch !== link.enableSearch) {
    updatedFields.push("enableSearch");
  }
  if (existing.enableCustomMetaTag !== link.enableCustomMetaTag) {
    updatedFields.push("enableCustomMetaTag");
  }
  if (existing.enableWatermark !== link.enableWatermark) {
    updatedFields.push("enableWatermark");
  }
  if (existing.domainId !== link.domainId) updatedFields.push("domainId");
  if (existing.audienceType !== link.audienceType) {
    updatedFields.push("audienceType");
  }
  if (existing.groupId !== link.groupId) updatedFields.push("groupId");
  if (existing.enableAllowList !== link.enableAllowList) {
    updatedFields.push("enableAllowList");
  }
  if (existing.enableDenyList !== link.enableDenyList) {
    updatedFields.push("enableDenyList");
  }
  if (existing.documentId !== link.documentId) {
    updatedFields.push("documentId");
  }
  if (existing.dataRoomId !== link.dataRoomId) {
    updatedFields.push("dataRoomId");
  }
  if (existing.linkType !== link.linkType) updatedFields.push("linkType");
  if (existing.isArchived !== link.isArchived) {
    updatedFields.push("isArchived");
  }
  if (existing.isActive !== link.isActive) {
    updatedFields.push("isActive");
  }
  if ((existing.password ?? null) !== (link.password ?? null)) {
    updatedFields.push("password");
  }
  if (existing.emailAuthenticated !== link.emailAuthenticated) {
    updatedFields.push("emailAuthenticated");
  }
  if (!sameJson(existing.allowList, link.allowList)) {
    updatedFields.push("allowList");
  }
  if (!sameJson(existing.denyList, link.denyList)) {
    updatedFields.push("denyList");
  }
  if (
    (existing.agreementDocumentId ?? null) !==
    (link.agreementDocumentId ?? null)
  ) {
    updatedFields.push("agreementDocumentId");
  }
  if ((existing.metaTitle ?? null) !== (link.metaTitle ?? null)) {
    updatedFields.push("metaTitle");
  }
  if ((existing.metaDescription ?? null) !== (link.metaDescription ?? null)) {
    updatedFields.push("metaDescription");
  }
  if ((existing.metaImage ?? null) !== (link.metaImage ?? null)) {
    updatedFields.push("metaImage");
  }
  if ((existing.metaFavicon ?? null) !== (link.metaFavicon ?? null)) {
    updatedFields.push("metaFavicon");
  }
  if (
    (existing.watermarkConfigId ?? null) !== (link.watermarkConfigId ?? null)
  ) {
    updatedFields.push("watermarkConfigId");
  }
  if (!sameJson(existing.watermarkConfigJson, link.watermarkConfigJson)) {
    updatedFields.push("watermarkConfigJson");
  }
  if (existing.viewerFolderUploadEnabled !== link.viewerFolderUploadEnabled) {
    updatedFields.push("viewerFolderUploadEnabled");
  }
  if (
    !sameJson(existing.viewerManagePermissions, link.viewerManagePermissions)
  ) {
    updatedFields.push("viewerManagePermissions");
  }
  if (existing.viewerUploadEnabled !== link.viewerUploadEnabled) {
    updatedFields.push("viewerUploadEnabled");
  }
  if (
    (existing.fileRequestNodeId ?? null) !== (link.fileRequestNodeId ?? null)
  ) {
    updatedFields.push("fileRequestNodeId");
  }
  if (
    (existing.fileRequestDataRoomNodeId ?? null) !==
    (link.fileRequestDataRoomNodeId ?? null)
  ) {
    updatedFields.push("fileRequestDataRoomNodeId");
  }
  if (existing.enableIndexFile !== link.enableIndexFile) {
    updatedFields.push("enableIndexFile");
  }
  if (existing.pauseWhenMuted !== link.pauseWhenMuted) {
    updatedFields.push("pauseWhenMuted");
  }
  if (existing.disablePlaybackSpeedChange !== link.disablePlaybackSpeedChange) {
    updatedFields.push("disablePlaybackSpeedChange");
  }
  if (existing.disableFastForward !== link.disableFastForward) {
    updatedFields.push("disableFastForward");
  }
  if ((existing.brandKitId ?? null) !== (link.brandKitId ?? null)) {
    updatedFields.push("brandKitId");
  }
  if (input.tagIds !== undefined) updatedFields.push("tags");
  if (
    input.customFieldsEnabled !== undefined ||
    input.customFields !== undefined
  ) {
    updatedFields.push("customFields");
  }
  if (input.boardSectionIds !== undefined) {
    updatedFields.push("boardSections");
  }
  if (input.dataroomNewContentPermissionPolicy !== undefined) {
    updatedFields.push("dataroomNewContentPermissionPolicy");
  }
  return updatedFields;
}
