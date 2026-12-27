import "server-only";

import { db, type Link as DbLink } from "@hvelv/db";
import { optionalPageQuery } from "@hvelv/shared/api/pagination";

import { isAdmin } from "@/features/auth";
import {
  assertListDataroomScope,
  linkAllowed,
  prepLinkPwd,
  type ApiActor,
} from "@/features/auth/server";
import {
  getLinks,
  isPersonalOnlyDocument,
  type LinksOptions,
} from "@/features/content/server";
import {
  createLinkInTx,
  DuplicateLinkKeyError,
} from "@/features/links/server/core/createLinkRecord";
import {
  updateLinkCore,
  type UpdateLinkCoreInput,
} from "@/features/links/server/core/linkCrud";
import { linkCrudApiError } from "@/features/links/server/core/linkCrudShared";
import type { MergedLinkOptions } from "@/features/links/shared/bulk/bulkCreateLinkMapper.ts";
import { clearLinkAuth } from "@/features/viewer/server";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  excludedRoomIds,
  filterVisibleRooms,
  roomVisibleToActor,
} from "@/lib/api/roomExclusion";
import { auditLink, LINK_ACT } from "@/lib/audit/dataroomAdminAudit";
import { orgIdFromHostedImageUrl } from "@/lib/storage/hostedImageUrl";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  assertLinkProtectionPermission,
  linkCarriesProtection,
} from "./core/linkProtection";

export type ListLinksFilters = Omit<LinksOptions, "organizationId">;

export async function listLinks(actor: ApiActor, filters: ListLinksFilters) {
  assertListDataroomScope(
    actor,
    filters.dataRoomId,
    "Link-scoped keys cannot list links; use GET /v1/links/:id",
  );
  if (
    filters.dataRoomId &&
    !(await roomVisibleToActor(filters.dataRoomId, actor))
  ) {
    return {
      links: [],
      total: 0,
      pageCount: 1,
      servedPage: 1,
      emptyReason: "no_visible_rooms",
    };
  }
  const page = optionalPageQuery({
    page: filters.page,
    perPage: filters.perPage,
  });
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return {
      links: [],
      total: 0,
      pageCount: 1,
      servedPage: 1,
      emptyReason: "no_visible_rooms",
    };
  }
  const visibleRoomIds =
    actor.dataroomIds && filters.dataRoomId === undefined
      ? await filterVisibleRooms(actor, actor.dataroomIds)
      : undefined;
  if (visibleRoomIds && visibleRoomIds.length === 0) {
    return {
      links: [],
      total: 0,
      pageCount: 1,
      servedPage: 1,
      emptyReason: "no_visible_rooms",
    };
  }
  // Session actors have no key scope, so the room-exclusion filter is the
  // only thing that stops an excluded member from reading a room's links.
  const excluded = await excludedRoomIds(actor);
  return getLinks({
    ...filters,
    organizationId: actor.organizationId,
    viewerUserId: actor.userId,
    ownOnlyUserId: undefined,
    ...(visibleRoomIds && visibleRoomIds.length > 0
      ? { dataRoomIds: visibleRoomIds }
      : {}),
    ...(excluded.length > 0 ? { excludeDataRoomIds: excluded } : {}),
    ...(page ? { page: page.page, perPage: page.perPage } : {}),
  });
}

export interface Link {
  id: string;
  name: string | null;
  linkType: DbLink["linkType"];
  documentId: string | null;
  dataRoomId: string | null;
  key: string | null;
  /** Custom domain the link is served on; null for the app domain. */
  domainSlug: string | null;
  allowDownload: boolean | null;
  emailProtected: boolean;
  hasPassword: boolean;
  enableEmbed: boolean;
  isActive: boolean;
  isArchived: boolean;
  expiresAt: Date | null;
  viewsCount: number;
  tags: Array<{ id: string; name: string; color: string | null }>;
  createdAt: Date;
  updatedAt: Date;
}

export type LoadedLink = {
  id: string;
  name: string | null;
  linkType: DbLink["linkType"];
  documentId: string | null;
  dataRoomId: string | null;
  fileRequestNodeId: string | null;
  key: string | null;
  allowDownload: boolean | null;
  emailProtected: boolean;
  password: string | null;
  enableEmbed: boolean;
  isActive: boolean;
  isArchived: boolean;
  expiresAt: Date | null;
  viewsCount: number | null;
  organizationId: string;
  enableWatermark: boolean | null;
  watermarkConfigId: string | null;
  watermarkConfigJson: unknown;
  viewerUploadEnabled: boolean | null;
  createdAt: Date;
  updatedAt: Date;
  watermarkConfig: { watermarkConfig: unknown } | null;
  Domain: { slug: string } | null;
  LinkTags: Array<{
    Tag: { id: string; name: string; color: string | null };
  }>;
};

export async function loadLink(
  actor: ApiActor,
  id: string,
): Promise<LoadedLink | null> {
  if (!linkAllowed(actor, id)) {
    return null;
  }
  const row = await db.query.Link.findFirst({
    columns: {
      id: true,
      name: true,
      linkType: true,
      documentId: true,
      dataRoomId: true,
      fileRequestNodeId: true,
      key: true,
      allowDownload: true,
      emailProtected: true,
      password: true,
      enableEmbed: true,
      isActive: true,
      isArchived: true,
      expiresAt: true,
      viewsCount: true,
      organizationId: true,
      enableWatermark: true,
      watermarkConfigId: true,
      watermarkConfigJson: true,
      viewerUploadEnabled: true,
      createdAt: true,
      updatedAt: true,
    },
    with: {
      watermarkConfig: { columns: { watermarkConfig: true } },
      Domain: { columns: { slug: true } },
      LinkTags: {
        columns: { linkId: true, tagId: true },
        with: { Tag: { columns: { id: true, name: true, color: true } } },
      },
    },
    where: { id, organizationId: actor.organizationId },
  });
  if (!row) return null;
  if (
    actor.dataroomIds &&
    (!row.dataRoomId || !actor.dataroomIds.includes(row.dataRoomId))
  ) {
    return null;
  }
  if (row.dataRoomId && !(await roomVisibleToActor(row.dataRoomId, actor))) {
    return null;
  }
  if (row.documentId && !row.dataRoomId) {
    try {
      await assertDocumentAccess(actor.organizationId, row.documentId, {
        userId: actor.userId,
        scope: actor.scope,
      });
    } catch {
      return null;
    }
  }
  return row;
}

function toLink(loaded: LoadedLink): Link {
  return {
    id: loaded.id,
    name: loaded.name,
    linkType: loaded.linkType,
    documentId: loaded.documentId,
    dataRoomId: loaded.dataRoomId,
    key: loaded.key,
    domainSlug: loaded.Domain?.slug ?? null,
    allowDownload: loaded.allowDownload,
    emailProtected: loaded.emailProtected,
    hasPassword: Boolean(loaded.password),
    enableEmbed: loaded.enableEmbed,
    isActive: loaded.isActive,
    isArchived: loaded.isArchived,
    expiresAt: loaded.expiresAt,
    viewsCount: loaded.viewsCount ?? 0,
    tags: loaded.LinkTags.map((linkTag) => ({
      id: linkTag.Tag.id,
      name: linkTag.Tag.name,
      color: linkTag.Tag.color,
    })),
    createdAt: loaded.createdAt,
    updatedAt: loaded.updatedAt,
  };
}

export async function findLink(
  actor: ApiActor,
  id: string,
): Promise<Link | null> {
  const row = await loadLink(actor, id);
  return row ? toLink(row) : null;
}

export type CreateLinkInput = MergedLinkOptions;

export type CreatedLink = {
  link: Link;
  detail: {
    id: string;
    name: string | null;
    linkType: DbLink["linkType"];
    documentId: string | null;
    dataRoomId: string | null;
    key: string | null;
    allowDownload: boolean | null;
    emailProtected: boolean;
    password: string | null;
    isActive: boolean;
    isArchived: boolean;
    expiresAt: Date | null;
    viewsCount: number | null;
    enableWatermark: boolean | null;
    watermarkConfigId: string | null;
    watermarkConfigJson: unknown;
    organizationId: string;
    createdAt: Date;
    updatedAt: Date;
  };
};

export { assertLinkProtectionPermission, linkCarriesProtection };

export async function createLink(
  actor: ApiActor,
  input: CreateLinkInput,
  auditUser?: { id: string; name: string | null; email: string },
): Promise<CreatedLink> {
  if (actor.linkIds) {
    throw new ApiError({
      code: "not_found",
      message: "Not found",
    });
  }
  assertLinkProtectionPermission(actor, input, "create");
  if (!input.documentId && !input.dataRoomId) {
    throw new ApiError({
      code: "bad_request",
      message: "documentId or dataroomId is required",
    });
  }
  if (input.documentId && input.dataRoomId) {
    throw new ApiError({
      code: "bad_request",
      message: "Provide documentId or dataroomId, not both",
    });
  }
  if (input.linkType === "DATAROOM_LINK" && !input.dataRoomId) {
    throw new ApiError({
      code: "bad_request",
      message: "DATAROOM_LINK requires dataroomId",
    });
  }
  if (
    (input.linkType === "DOCUMENT_LINK" ||
      input.linkType === "DOCUMENT_PERSONAL_LINK") &&
    !input.documentId
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Document link types require documentId",
    });
  }
  // Before the missing-dataroomId 400: a "pass dataroomId" hint would be
  // misleading, since a document link can never carry one.
  if (actor.dataroomIds && input.documentId && !input.dataRoomId) {
    throw new ApiError({
      code: "not_found",
      message: "Not found",
    });
  }
  if (actor.dataroomIds) {
    if (!input.dataRoomId) {
      throw new ApiError({
        code: "bad_request",
        message: "Dataroom-scoped keys must pass dataroomId",
      });
    }
    if (!actor.dataroomIds.includes(input.dataRoomId)) {
      throw new ApiError({
        code: "not_found",
        message: "Not found",
      });
    }
  }

  const [doc, group, tags] = await Promise.all([
    input.documentId
      ? db.query.document.findFirst({
          where: {
            id: input.documentId,
            organizationId: actor.organizationId,
            status: "active",
          },
          columns: { type: true, downloadOnly: true, ownerId: true },
        })
      : null,
    input.groupId
      ? db.query.ViewerGroup.findFirst({
          columns: { id: true, dataRoomId: true, archivedAt: true },
          where: { id: input.groupId, organizationId: actor.organizationId },
        })
      : null,
    input.tagIds?.length
      ? db.query.Tag.findMany({
          columns: { id: true },
          where: {
            organizationId: actor.organizationId,
            id: { in: input.tagIds },
          },
        })
      : null,
  ]);

  let documentType: string | null = null;
  let documentDownloadOnly = false;
  if (input.documentId) {
    if (!doc) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }
    await assertDocumentAccess(actor.organizationId, input.documentId, {
      userId: actor.userId,
      scope: actor.scope,
      document: { ownerId: doc.ownerId },
    });
    documentType = doc.type;
    documentDownloadOnly = doc.downloadOnly;
  }

  // Room ownership and exclusion are enforced by createLinkCore.
  if (input.groupId) {
    if (!group) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    if (group.archivedAt) {
      throw new ApiError({
        code: "bad_request",
        message: "Archived groups cannot be assigned to links.",
      });
    }
    if (
      input.dataRoomId &&
      group.dataRoomId &&
      group.dataRoomId !== input.dataRoomId
    ) {
      throw new ApiError({
        code: "bad_request",
        message: "Group does not belong to this data room",
      });
    }
  }

  if (input.tagIds?.length) {
    const found = new Set((tags ?? []).map((t) => t.id));
    const missing = input.tagIds.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new ApiError({
        code: "not_found",
        message: `Tag${missing.length > 1 ? "s" : ""} not found: ${missing.join(", ")}`,
      });
    }
  }

  const derivedDocumentLinkType = input.documentId
    ? (await isPersonalOnlyDocument(db, actor.organizationId, input.documentId))
      ? "DOCUMENT_PERSONAL_LINK"
      : "DOCUMENT_LINK"
    : undefined;
  const merged: MergedLinkOptions = {
    ...input,
    // Download-only docs are unusable through a link without downloads.
    allowDownload: documentDownloadOnly ? true : input.allowDownload,
    // A bare dataroomId on a collect link is that room's upload destination.
    ...(input.linkType === "FILE_REQUEST_LINK" &&
    input.dataRoomId &&
    !input.fileRequestDataRoomId
      ? { fileRequestDataRoomId: input.dataRoomId }
      : {}),
    // DOCUMENT_* types always derive from placements (explicit family
    // values are corrected, never trusted); room/collect stay explicit.
    linkType:
      input.linkType === "FILE_REQUEST_LINK"
        ? "FILE_REQUEST_LINK"
        : input.dataRoomId
          ? "DATAROOM_LINK"
          : (derivedDocumentLinkType ?? input.linkType),
  };

  let result;
  try {
    result = await db.transaction(async (tx) =>
      createLinkInTx(tx, merged, {
        organizationId: actor.organizationId,
        documentType,
        documentDownloadOnly,
        userId: actor.userId,
        scope: actor.scope,
        dataroomIds: actor.dataroomIds,
        linkIds: actor.linkIds,
      }),
    );
  } catch (error) {
    if (error instanceof DuplicateLinkKeyError) {
      throw new ApiError({
        code: "conflict",
        message: "A link with this key already exists",
      });
    }
    throw error;
  }

  enqueueWebhooks(actor.organizationId, result.dispatch);

  auditLink(
    actor.organizationId,
    auditUser ?? { id: actor.userId, name: null, email: "" },
    result.link,
    LINK_ACT.created,
  );

  // Re-read: tags are written in the same transaction and the domain lives on
  // a join, so a hand-built shape would drift from GET.
  const link = await findLink(actor, result.link.id);
  if (!link) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Created link could not be loaded",
    });
  }

  return { link, detail: result.link };
}

export type UpdateLinkInput = UpdateLinkCoreInput;

export type UpdatedLink = {
  link: Link;
  detail: {
    id: string;
    name: string | null;
    linkType: DbLink["linkType"];
    documentId: string | null;
    dataRoomId: string | null;
    key: string | null;
    allowDownload: boolean | null;
    emailProtected: boolean;
    isActive: boolean;
    isArchived: boolean;
    expiresAt: Date | null;
    organizationId: string;
    enableWatermark: boolean | null;
    watermarkConfigId: string | null;
    watermarkConfigJson: unknown;
    createdAt: Date;
    updatedAt: Date;
  };
};

export async function updateLink(
  actor: ApiActor,
  id: string,
  input: UpdateLinkInput,
  auditUser?: { id: string; name: string | null; email: string },
  ifMatch?: number | null,
  existing?: { id: string },
): Promise<UpdatedLink | null> {
  if (actor.linkIds && !actor.linkIds.includes(id)) return null;
  const current = existing ?? (await findLink(actor, id));
  if (!current) return null;

  if (Object.keys(input).length === 0) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }
  // No presence-based protection assert here: the core's under-lock
  // effective-diff gate (protectionDiffError) is authoritative — a
  // presence check would over-block same-value echoes.

  // Inline watermark JSON is written verbatim by the core: the hosted
  // image must belong to this workspace (the uploadWatermarkImage paths
  // already enforce this; v1 PATCH bypassed it).
  const wmImageUrl = input.watermarkConfigJson?.image?.url;
  if (
    wmImageUrl &&
    orgIdFromHostedImageUrl(wmImageUrl) !== actor.organizationId
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "Watermark image must belong to this workspace",
    });
  }

  // The core writes the password verbatim (dashboard/legacy transports hash
  // upstream); hash here so v1 PATCH never stores plaintext. A null
  // password clears the stored secret.
  let coreInput = input;
  if (input.password !== undefined) {
    if (input.password === null) {
      coreInput = { ...input, password: "" };
    } else {
      const pwdRow = await db.query.Link.findFirst({
        columns: { password: true },
        where: { id, organizationId: actor.organizationId },
      });
      const hashed = await prepLinkPwd(
        true,
        input.password,
        pwdRow?.password ?? null,
      );
      coreInput = { ...input, password: hashed ?? "" };
    }
  }

  const result = await db.transaction(async (tx) =>
    updateLinkCore(tx, id, coreInput, {
      organizationId: actor.organizationId,
      userId: actor.userId,
      scope: actor.scope,
      dataroomIds: actor.dataroomIds,
      linkIds: actor.linkIds,
      // Authoritative under-lock diff gate in the core (the service-level
      // assert above runs on a pre-tx snapshot).
      canManageProtection: isAdmin(actor.role),
      ifMatch,
    }),
  );

  if (!result.ok) {
    if (result.error.code === "link_not_found") return null;
    throw linkCrudApiError(result.error, "Link update failed");
  }

  if (result.data.policyChanged) {
    await clearLinkAuth(id).catch((error: unknown) => {
      console.error(
        "Failed to clean up link credentials after policy change",
        error,
      );
    });
  }
  enqueueWebhooks(actor.organizationId, result.data.dispatch);

  const act =
    input.isArchived === true
      ? LINK_ACT.archived
      : input.isArchived === false
        ? LINK_ACT.unarchived
        : LINK_ACT.updated;
  auditLink(
    actor.organizationId,
    auditUser ?? { id: actor.userId, name: null, email: "" },
    result.data.link,
    act,
  );
  const link = await findLink(actor, id);
  if (!link) return null;
  return { link, detail: result.data.link };
}

export async function archiveLink(
  actor: ApiActor,
  id: string,
  ifMatch?: number | null,
): Promise<boolean> {
  const existing = await findLink(actor, id);
  if (!existing) return false;

  // Skip a second access load: we already proved the actor can see `existing`.
  const result = await db.transaction(async (tx) =>
    updateLinkCore(
      tx,
      id,
      { isArchived: true },
      {
        organizationId: actor.organizationId,
        userId: actor.userId,
        scope: actor.scope,
        dataroomIds: actor.dataroomIds,
        linkIds: actor.linkIds,
        ifMatch,
      },
    ),
  );
  if (!result.ok) {
    if (result.error.code === "link_not_found") return false;
    throw linkCrudApiError(result.error, "Link archive failed");
  }

  enqueueWebhooks(actor.organizationId, result.data.dispatch);

  auditLink(
    actor.organizationId,
    { id: actor.userId, name: null, email: "" },
    result.data.link,
    LINK_ACT.archived,
  );
  return true;
}
