import "server-only";

import path from "node:path";

import {
  db,
  eq,
  isNull,
  ne,
  type DbOrTx,
  type DocumentStorageType,
} from "@hvelv/db";
import { document, DocumentVersion, node } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";

import {
  assertFeatureAllowed,
  assertPersonalSpace,
} from "@/features/billing/server";
import { nameKeyOf, type NodeScope } from "@/features/content/server";
import { type RoomActor } from "@/features/datarooms/server";
import { claimUploadKeys } from "@/features/documents/server/uploads/claimUploadKeys";
import { ApiError, DuplicateNameError } from "@/lib/api/errors";
import type { AuditUser } from "@/lib/audit/auditActor";
import {
  getFileCategoryFromMime,
  isEffectiveDownloadOnly,
  isExternalDocumentType,
} from "@/lib/constants/fileTypes";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { defaultSheetNames, sanitizeSheetNames } from "@/lib/sheet/sheetNames";
import { toFields } from "@/lib/storage/storageTarget";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import { shortNameId } from "@/lib/utils/collisionName";

/** Dedupe + cap upload-time tag ids once at persist entry: schemas allow
 *  duplicates, and inserting them raw PK-fails the whole create. */
export function normalizeUploadTagIds(
  tagIds: string[] | undefined,
): string[] | undefined {
  if (!tagIds) return tagIds;
  const unique = [...new Set(tagIds)];
  if (unique.length > MAX_TAGS_PER_ENTITY) {
    throw new ApiError({ code: "bad_request", message: "Too many tags" });
  }
  return unique;
}

export async function assertAgreementsAllowed(
  organizationId: string,
): Promise<void> {
  await assertFeatureAllowed(
    organizationId,
    "oneClickNda",
    "Agreements require the Business plan. Upgrade to create agreements.",
  );
}

export async function assertSourceLinkOwned(
  sourceLinkId: string | null | undefined,
  organizationId: string,
): Promise<void> {
  if (!sourceLinkId) return;
  const sourceLink = await db.query.Link.findFirst({
    columns: { id: true },
    where: { id: sourceLinkId, organizationId },
  });
  if (!sourceLink) {
    throw new ApiError({
      code: "not_found",
      message: "Source link not found for this organization",
    });
  }
}

export function assertSectionTarget(
  dataRoomId: string | null | undefined,
  intoSectionId: string | null | undefined,
): void {
  if (!dataRoomId && intoSectionId) {
    throw new ApiError({
      code: "bad_request",
      message: "Sections are only available in datarooms",
    });
  }
}

/** Keep a source view only when it belongs to the same link and org. */
export async function ownedSourceView(
  viewId: string | null,
  sourceLinkId: string | null,
  organizationId: string,
): Promise<string | null> {
  if (!viewId || !sourceLinkId) return null;
  const view = await db.query.View.findFirst({
    columns: { id: true },
    where: { id: viewId, linkId: sourceLinkId, organizationId },
  });
  return view?.id ?? null;
}

export function assertUploadKeyOwned(
  organizationId: string,
  key: string | null | undefined,
  storageType?: string | null | undefined,
): void {
  if (
    !keyOrgMatches(organizationId, key, {
      allowMissing: storageType === "EXTERNAL",
    })
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid upload key for this organization",
    });
  }
}

/** Queue after the response so upload latency skips the Trigger round trip; lost dispatches surface as a UI retry. */
export async function dispatchVersionProcessing(
  versions: Array<{
    versionId: string;
    type: string | null;
    contentType: string | null;
    fileSize: number;
  }>,
  organizationId: string,
): Promise<void> {
  if (versions.length === 0) return;
  const { queueAfterResponse } =
    await import("@/features/documents/server/versions/queueVersionProcessing");
  await queueAfterResponse(versions, { organizationId });
}

function pickUniqueName(
  originalName: string,
  isTaken: (candidate: string) => boolean,
): string {
  const nameParts = originalName.split(".");
  const hasExtension = nameParts.length > 1;
  const baseName = hasExtension
    ? nameParts.slice(0, -1).join(".")
    : originalName;
  const extension = hasExtension
    ? `.${defined(nameParts[nameParts.length - 1])}`
    : "";
  if (!isTaken(originalName)) {
    return originalName;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const candidate = `${baseName} (${shortNameId()})${extension}`;
    if (!isTaken(candidate)) {
      return candidate;
    }
  }
  throw new DuplicateNameError("Too many documents with similar names");
}

/** Sets passed here are keyed by nameKeyOf (NFC + trim + lowercase). */
function uniqueDisplayName(
  originalName: string,
  usedKeys: Set<string>,
): string {
  const picked = pickUniqueName(originalName, (candidate) =>
    usedKeys.has(nameKeyOf(candidate)),
  );
  usedKeys.add(nameKeyOf(picked));
  return picked;
}
export { uniqueDisplayName };

/** One reservation set per (scope, parent): siblings are scoped, not org-wide. */
export function placementKey(
  scope: NodeScope,
  parentId: string | null,
): string {
  const owner =
    scope.spaceType === "DATAROOM"
      ? scope.dataRoomId
      : scope.spaceType === "PERSONAL"
        ? `${scope.organizationId}:${scope.ownerId}`
        : scope.organizationId;
  return `${scope.spaceType}:${owner}:${parentId ?? ""}`;
}

/** Picks the next name free in every placement the document gets. */
export function allocateFreeName(
  originalName: string,
  collisionSets: ReadonlyArray<Set<string>>,
): string {
  const candidate = pickUniqueName(originalName, (probe) => {
    const key = nameKeyOf(probe);
    return collisionSets.some((set) => set.has(key));
  });
  const key = nameKeyOf(candidate);
  for (const set of collisionSets) set.add(key);
  return candidate;
}

type DocumentFacts = {
  type: string | null;
  isDownloadOnly: boolean;
  finalSheetNames: string[];
  originalFileName: string | null;
};

export function resolveDocumentFacts(args: {
  documentInput: DocumentInput;
  sheetNames: Array<string | null>;
  storedSize: number;
}): DocumentFacts {
  const { documentInput, sheetNames, storedSize } = args;
  const {
    name,
    key,
    externalUri,
    contentType,
    type: providedType,
  } = documentInput;
  const type =
    providedType || getFileCategoryFromMime(contentType || "") || null;
  if (isExternalDocumentType(type) && !externalUri) {
    throw new Error(
      `externalUri is required for ${type === "notion" ? "Notion" : "Link"} documents`,
    );
  }

  const finalSheetNames = (() => {
    if (type !== "sheet") return [];
    const names = sanitizeSheetNames(sheetNames);
    return names.length > 0 ? names : defaultSheetNames(1);
  })();
  const originalFileName = key ? name || path.basename(key) : name;

  return {
    type,
    isDownloadOnly: isEffectiveDownloadOnly({
      downloadOnly: false,
      type,
      contentType,
      fileSize: storedSize,
    }),
    finalSheetNames,
    originalFileName: originalFileName || null,
  };
}

/** Single source of truth for the `document` row shape (single + bulk writers). */
export function documentRowValues(args: {
  name: string;
  type: string | null;
  contentType: string | null;
  storageType: DocumentStorageType;
  key: string | null | undefined;
  originalFileName: string | null;
  externalUri: string | null | undefined;
  storedSize: number;
  isDownloadOnly: boolean;
  numPages: number | undefined;
  organizationId: string;
  ownerId: string | null;
  metadata: Record<string, unknown> | null | undefined;
  uploadedByViewerId: string | null | undefined;
  sourceLinkId: string | null | undefined;
  sourceViewId?: string | null | undefined;
  isAgreement: boolean;
}) {
  return {
    name: args.name,
    description: null,
    type: args.type,
    contentType: args.contentType || null,
    storageType: args.storageType,
    originalFilePath: args.key || null,
    originalFileName: args.originalFileName,
    externalUri: args.externalUri || null,
    fileSize: args.storedSize,
    downloadOnly: args.isDownloadOnly,
    downloadOnlyIntent: false,
    status: "active" as const,
    pageCount: args.numPages || 1,
    organizationId: args.organizationId,
    ownerId: args.ownerId,
    metadata: args.metadata ?? null,
    uploadedByViewerId: args.uploadedByViewerId ?? null,
    sourceLinkId: args.sourceLinkId ?? null,
    sourceViewId: args.sourceViewId ?? null,
    isAgreement: args.isAgreement,
  };
}

/** Single source of truth for the primary `DocumentVersion` row shape. */
export function versionRowValues(args: {
  documentId: string;
  type: string | null;
  contentType: string | null;
  storageType: DocumentStorageType;
  key: string | null | undefined;
  originalFileName: string | null;
  externalUri: string | null | undefined;
  storedSize: number;
  numPages: number | undefined;
  sheetNames: string[];
  actorUserId: string;
  storageTarget?: StorageTarget | undefined;
}) {
  return {
    // Stamp where the bytes live: later destination changes must not
    // re-route this version's reads to a different bucket. Always emit the
    // keys (null when unstamped) so bulk inserts keep one row shape.
    ...(args.storageTarget
      ? toFields(args.storageTarget)
      : {
          bucket: null,
          region: null,
          provider: null,
          endpoint: null,
          credentialId: null,
          keyPrefix: null,
          forcePathStyle: null,
        }),
    documentId: args.documentId,
    versionNumber: 1,
    versionName: null,
    type: args.type,
    contentType: args.contentType || null,
    storageType: args.storageType,
    originalFilePath: args.key || null,
    originalFileName: args.originalFileName,
    externalUri: args.externalUri || null,
    fileSize: args.storedSize,
    pageCount: args.numPages || 1,
    sheetsName: args.sheetNames,
    isPrimary: true,
    createdById: args.actorUserId,
  };
}

export type NameScope = {
  organizationId: string;
  folderId: string | null;
  dataRoomId?: string | null | undefined;
  roomFolderId?: string | null | undefined;
  personalOwnerId?: string | null | undefined;
  excludeDocumentId?: string | undefined;
};

async function libraryNameTaken(
  client: DbOrTx,
  opts: NameScope & {
    name: string;
  },
): Promise<boolean> {
  const key = nameKeyOf(opts.name);
  const [row] = await client
    .select({ id: node.id })
    .from(node)
    .where(
      andAll(
        eq(node.organizationId, opts.organizationId),
        eq(node.spaceType, "LIBRARY"),
        opts.folderId
          ? eq(node.parentId, opts.folderId)
          : isNull(node.parentId),
        eq(node.status, "active"),
        eq(node.nameKey, key),
        ...(opts.excludeDocumentId
          ? [ne(node.documentId, opts.excludeDocumentId)]
          : []),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function claimUploadKey(
  tx: DbOrTx,
  organizationId: string,
  key: string | null | undefined,
  scope: Parameters<typeof claimUploadKeys>[3],
): Promise<typeof document.$inferSelect | null> {
  if (!key) return null;
  const claimed = await claimUploadKeys(tx, organizationId, [key], scope);
  return claimed.get(key) ?? null;
}

async function roomNameTaken(
  client: DbOrTx,
  opts: NameScope & {
    name: string;
  },
): Promise<boolean> {
  if (!opts.dataRoomId) return false;
  const key = nameKeyOf(opts.name);
  const [row] = await client
    .select({ id: node.id })
    .from(node)
    .where(
      andAll(
        eq(node.dataRoomId, opts.dataRoomId),
        eq(node.spaceType, "DATAROOM"),
        opts.roomFolderId
          ? eq(node.parentId, opts.roomFolderId)
          : isNull(node.parentId),
        eq(node.status, "active"),
        eq(node.nameKey, key),
        ...(opts.excludeDocumentId
          ? [ne(node.documentId, opts.excludeDocumentId)]
          : []),
      ),
    )
    .limit(1);
  return Boolean(row);
}

async function personalNameTaken(
  client: DbOrTx,
  opts: NameScope & {
    name: string;
  },
): Promise<boolean> {
  if (!opts.personalOwnerId) return false;
  const key = nameKeyOf(opts.name);
  const [row] = await client
    .select({ id: node.id })
    .from(node)
    .where(
      andAll(
        eq(node.organizationId, opts.organizationId),
        eq(node.spaceType, "PERSONAL"),
        eq(node.ownerId, opts.personalOwnerId),
        opts.folderId
          ? eq(node.parentId, opts.folderId)
          : isNull(node.parentId),
        eq(node.status, "active"),
        eq(node.nameKey, key),
        ...(opts.excludeDocumentId
          ? [ne(node.documentId, opts.excludeDocumentId)]
          : []),
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function isDisplayNameTaken(
  client: DbOrTx,
  opts: NameScope & {
    name: string;
  },
): Promise<boolean> {
  if (opts.personalOwnerId) {
    return personalNameTaken(client, opts);
  }
  const libraryTaken = await libraryNameTaken(client, opts);
  if (libraryTaken) return true;
  if (opts.dataRoomId) {
    return roomNameTaken(client, opts);
  }
  return false;
}

export async function allocateUniqueName(
  client: DbOrTx,
  originalName: string,
  scope: NameScope,
  usedLower: Set<string>,
): Promise<string> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const peek = new Set(usedLower);
    let candidate: string;
    try {
      candidate = uniqueDisplayName(originalName, peek);
    } catch {
      throw new DuplicateNameError("Too many documents with similar names");
    }
    const taken = await isDisplayNameTaken(client, {
      ...scope,
      name: candidate,
    });
    usedLower.add(nameKeyOf(candidate));
    if (!taken) return candidate;
  }
  throw new DuplicateNameError("Too many documents with similar names");
}

export interface DocumentInput {
  name: string;
  key?: string | undefined;
  externalUri?: string | undefined;
  storageType: DocumentStorageType;
  contentType: string | null;
  fileSize?: number | null | undefined;
  numPages?: number | undefined;
  type?: string | undefined;
}

export type RoomAuditCapture = {
  folderName: string | null;
  foldersCreated: Array<{
    roomFolderId: string;
    parentRoomFolderId: string | null;
    name: string;
  }>;
};

export interface NewDocumentOptions {
  documentInput: DocumentInput;
  /** The member placing into `dataRoomId`, or `null` for a link-authorized viewer upload. */
  roomActor: RoomActor;
  storageTarget?: StorageTarget | undefined;
  sheetNames?: Array<string | null> | undefined;
  organizationId: string;
  ownerId: string | null;
  actorUserId: string;
  destinationFolderId?: string | null | undefined;
  relativePath?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  /** Land in this member's private space. */
  personalOwnerId?: string | null | undefined;
  roomTargetFolderId?: string | null | undefined;
  isRoomRootUpload?: boolean | undefined;
  libraryVisible?: boolean | undefined;
  isAgreement?: boolean | undefined;
  uploadedByViewerId?: string | null | undefined;
  sourceLinkId?: string | null | undefined;
  /** Kept only for the source link's viewer visit. */
  sourceViewId?: string | null | undefined;
  finalizeToRoom?: boolean | undefined;
  tagIds?: string[] | undefined;
  metadata?: Record<string, unknown> | null | undefined;
  auditActor?: AuditUser | undefined;
  roomAudit?: RoomAuditCapture | undefined;
  resolvedFolderIds?:
    | {
        folderId: string | null;
        roomFolderId: string | null;
        roomFolderName?: string | null | undefined;
      }
    | null
    | undefined;
  intoSectionId?: string | null | undefined;
  /** Caller batches processing dispatch for many documents in one operation. */
  deferProcessingDispatch?: boolean | undefined;
  /** Runs inside the document transaction, before commit. */
  onCreated?:
    | ((
        tx: DbOrTx,
        created: {
          id: string;
          versions: Array<typeof DocumentVersion.$inferSelect>;
          reused: boolean;
        },
      ) => Promise<void>)
    | undefined;
}

export const MAX_NAME_INSERT_RETRIES = 5;

export const SIZE_LOOKUP_CONCURRENCY = 8;

type RoomSyncTarget = {
  dataRoomId: string;
  folders: Array<{
    roomFolderId: string;
    parentRoomFolderId: string | null;
  }>;
  documents: Array<{
    documentId: string;
    roomFolderId: string | null;
  }>;
  /** A visitor's upload: hidden from every room link until approved. */
  hideFromAllLinks: boolean;
};
/** Runs in the placing transaction, so new items are never briefly (or, on a
 *  failed background write, permanently) visible to "exclude" links. */
export async function syncRoomContent(
  tx: DbOrTx,
  target: RoomSyncTarget,
): Promise<void> {
  const { syncNewContentLinkPerms } = await import("@/features/sharing/server");
  await syncNewContentLinkPerms({
    client: tx,
    dataRoomId: target.dataRoomId,
    folders: target.folders,
    documents: target.documents,
    hideFromAllLinks: target.hideFromAllLinks,
  });
}

export async function assertPersonalUpload(opts: {
  personalOwnerId: string;
  dataRoomId: string | null;
  actorUserId: string;
  organizationId: string;
}): Promise<void> {
  if (opts.dataRoomId) {
    throw new ApiError({
      code: "bad_request",
      message: "Personal documents cannot also be placed in a data room",
    });
  }
  if (opts.personalOwnerId !== opts.actorUserId) {
    throw new ApiError({
      code: "forbidden",
      message: "You can only upload to your own personal space",
    });
  }
  await assertPersonalSpace(opts.organizationId);
}
