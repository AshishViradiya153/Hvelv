import "server-only";

import { and, eq, inArray, type DbOrTx, type Link as LinkRow } from "@hvelv/db";
import { CustomField, Link } from "@hvelv/db/schema";

import { linkDomainFeature } from "@/features/billing";
import { lockedPlanFeatures } from "@/features/billing/server";
import {
  advisoryXactLock,
  isPersonalOnlyDocument,
} from "@/features/content/server";
import { bumpDocumentLinkCounts } from "@/features/documents/server";
import {
  linkKeyConflictWhere,
  linkKeyLockKey,
} from "@/features/links/server/core/linkCrudShared";
import { buildLinkDispatch } from "@/features/links/server/core/linkDispatch";
import { revalidateLinks } from "@/features/links/server/status/cacheTags";
import {
  getLinkCreateContext,
  resolveEnableSearch,
} from "@/features/links/shared/core/linkCreateContext";
import { buildMetaTagFields } from "@/features/links/shared/utils/linkUtils.ts";
import { isDocumentAccessible } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

const RETARGETABLE_LINK_TYPES = [
  "DOCUMENT_LINK",
  "DOCUMENT_PERSONAL_LINK",
] as const;

type RetargetableLinkType = (typeof RETARGETABLE_LINK_TYPES)[number];

function isRetargetableLinkType(
  linkType: string,
): linkType is RetargetableLinkType {
  return (RETARGETABLE_LINK_TYPES as readonly string[]).includes(linkType);
}

type RetargetLinkDocumentError =
  | { code: "link_not_found" }
  | { code: "unsupported_link_type" }
  | { code: "link_archived" }
  | { code: "same_document" }
  | { code: "document_not_found" }
  | { code: "document_inaccessible" }
  | { code: "document_archived" }
  | { code: "document_deleted" }
  | { code: "agreement_document_not_allowed" }
  | { code: "key_conflict" }
  | { code: "failed" };

export type Retarget =
  | {
      ok: true;
      data: {
        link: LinkRow;
        fromDocumentId: string | null;
        fromDocumentName: string | null;
        toDocumentId: string;
        toDocumentName: string;
        childCount: number;
        roomIds: string[];
        dispatch: Dispatch | null;
      };
    }
  | { ok: false; error: RetargetLinkDocumentError };

export type RetargetLinkDocumentInput = {
  linkId: string;
  organizationId: string;
  documentId: string;
  userId: string;
  scope: "ALL" | "SHARED";
  linkIds?: string[] | null | undefined;
  dataroomIds?: string[] | null | undefined;
};

export async function retargetLinkDocumentCore(
  tx: DbOrTx,
  input: RetargetLinkDocumentInput,
): Promise<Retarget> {
  const documentId = input.documentId.trim();
  if (!documentId) {
    return { ok: false, error: { code: "document_not_found" } };
  }

  // The link counters are a read-modify-write over the link row: without
  // this lock two concurrent retargets apply the same delta twice.
  await advisoryXactLock(
    tx,
    `link:update:${input.organizationId}:${input.linkId}`,
  );

  // Serialize with invitation child materialization, which locks the parent
  // before inserting a child.
  const [lockedParent] = await tx
    .select({ id: Link.id })
    .from(Link)
    .where(
      and(
        eq(Link.id, input.linkId),
        eq(Link.organizationId, input.organizationId),
      ),
    )
    .for("update")
    .limit(1);
  if (!lockedParent) {
    return { ok: false, error: { code: "link_not_found" } };
  }

  const existing = await tx.query.Link.findFirst({
    columns: {
      id: true,
      name: true,
      documentId: true,
      agreementDocumentId: true,
      dataRoomId: true,
      linkType: true,
      allowDownload: true,
      isArchived: true,
      enableWatermark: true,
      enableScreenFencing: true,
      enableSearch: true,
      organizationId: true,
      domainId: true,
    },
    where: { id: input.linkId, organizationId: input.organizationId },
  });

  if (!existing) {
    return { ok: false, error: { code: "link_not_found" } };
  }
  if (input.linkIds && !input.linkIds.includes(input.linkId)) {
    return { ok: false, error: { code: "link_not_found" } };
  }
  // Dataroom-narrowed keys must not retarget a link outside their rooms;
  // enforcing here uses the row already locked in this transaction.
  if (
    input.dataroomIds &&
    (!existing.dataRoomId || !input.dataroomIds.includes(existing.dataRoomId))
  ) {
    return { ok: false, error: { code: "link_not_found" } };
  }
  if (!isRetargetableLinkType(existing.linkType)) {
    return { ok: false, error: { code: "unsupported_link_type" } };
  }
  if (existing.isArchived) {
    return { ok: false, error: { code: "link_archived" } };
  }
  if (existing.documentId === documentId) {
    return { ok: false, error: { code: "same_document" } };
  }

  const nextDoc = await tx.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      ownerId: true,
      isAgreement: true,
      isArchived: true,
      deletedAt: true,
      downloadOnly: true,
      type: true,
    },
    where: {
      id: documentId,
      organizationId: input.organizationId,
      status: "active",
    },
  });

  if (!nextDoc) {
    return { ok: false, error: { code: "document_not_found" } };
  }
  if (nextDoc.deletedAt) {
    return { ok: false, error: { code: "document_deleted" } };
  }
  if (nextDoc.isArchived) {
    return { ok: false, error: { code: "document_archived" } };
  }
  if (nextDoc.isAgreement) {
    return { ok: false, error: { code: "agreement_document_not_allowed" } };
  }

  const accessible = await isDocumentAccessible({
    organizationId: input.organizationId,
    documentId: nextDoc.id,
    userId: input.userId,
    scope: input.scope,
    document: { ownerId: nextDoc.ownerId },
    dbOrTx: tx,
  });
  if (!accessible) {
    return { ok: false, error: { code: "document_inaccessible" } };
  }

  const fromDocumentId = existing.documentId;
  if (fromDocumentId) {
    const sourceAccessible = await isDocumentAccessible({
      organizationId: input.organizationId,
      documentId: fromDocumentId,
      userId: input.userId,
      scope: input.scope,
      dbOrTx: tx,
    });
    if (!sourceAccessible) {
      return { ok: false, error: { code: "document_inaccessible" } };
    }
  }
  const fromDoc = fromDocumentId
    ? await tx.query.document.findFirst({
        columns: { name: true, downloadOnly: true },
        where: { id: fromDocumentId, organizationId: input.organizationId },
      })
    : null;
  const fromDocumentName = fromDoc?.name ?? null;
  const now = new Date();

  // Invitation children still on the previous doc — archived included: left behind, they'd resurface
  // on the old doc if unarchived after the parent moved. Counters move only for active rows.
  const childRows =
    fromDocumentId == null
      ? []
      : await tx.query.Link.findMany({
          columns: { id: true, isArchived: true, agreementDocumentId: true },
          where: {
            parentLinkId: existing.id,
            organizationId: input.organizationId,
            documentId: fromDocumentId,
            linkType: { in: [...RETARGETABLE_LINK_TYPES] },
          },
        });

  // Lock every child (sorted, after the parent — same order as purge/group delete) before reading
  // deltas, so a concurrent direct retarget serializes instead of drifting counters.
  for (const childId of childRows.map((row) => row.id).sort()) {
    await advisoryXactLock(
      tx,
      `link:update:${input.organizationId}:${childId}`,
    );
  }
  // Fresh read under lock: a child retargeted since the snapshot above no
  // longer points at fromDocumentId and must be neither rewritten nor counted.
  const freshRows =
    childRows.length === 0
      ? []
      : await tx.query.Link.findMany({
          columns: {
            id: true,
            isArchived: true,
            documentId: true,
            agreementDocumentId: true,
          },
          where: {
            id: { in: childRows.map((row) => row.id) },
            organizationId: input.organizationId,
          },
        });
  const retargetChildren = freshRows.filter(
    (row) => row.documentId === fromDocumentId,
  );

  const linkIds = [existing.id, ...retargetChildren.map((row) => row.id)];
  const childCount = retargetChildren.length;
  const activeLinks = [
    {
      agreementDocumentId: existing.agreementDocumentId,
      isArchived: false,
    },
    ...retargetChildren.filter((row) => !row.isArchived),
  ];

  const nextPersonal = await isPersonalOnlyDocument(
    tx,
    input.organizationId,
    nextDoc.id,
  );
  const nextAllowDownload = nextDoc.downloadOnly
    ? true
    : fromDoc?.downloadOnly
      ? false
      : undefined;
  // Re-clamp type-dependent flags for the new doc, mirroring create (watermark/fencing exemptions,
  // custom fields need page-convertible non-media, search needs a searchable target).
  const nextCtx = getLinkCreateContext({
    documentType: nextDoc.type,
    documentDownloadOnly: nextDoc.downloadOnly,
    isDataroom: Boolean(existing.dataRoomId),
  });
  const clearWatermarkFencing =
    nextCtx.isWatermarkFencingExempt || nextCtx.documentDownloadOnly;
  const clampCustomFields = nextCtx.isMedia || !nextCtx.isPageConvertible;
  // Same entitlement rule as update: a locked domain strips on any save.
  // Retargetable types are DOCUMENT_* only, so the doc-domain axis applies.
  const planLocked = await lockedPlanFeatures(input.organizationId);
  const domainLocked = planLocked(linkDomainFeature(false));
  if (domainLocked) {
    // Probe default-namespace collisions under lock before stripping.
    const keyRows = await tx.query.Link.findMany({
      columns: { id: true, key: true },
      where: {
        id: { in: linkIds },
        organizationId: input.organizationId,
      },
    });
    // Pairwise: siblings in this set sharing a canonical key would both
    // strip to the default namespace and collide on the unique index.
    const seenKeys = new Set<string>();
    for (const row of keyRows) {
      if (!row.key) continue;
      const canonical = row.key.normalize("NFC").toLowerCase();
      if (seenKeys.has(canonical)) {
        return { ok: false, error: { code: "key_conflict" } };
      }
      seenKeys.add(canonical);
    }
    for (const row of keyRows) {
      if (!row.key) continue;
      await advisoryXactLock(tx, linkKeyLockKey(null, row.key));
      const conflict = await tx.query.Link.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) => linkKeyConflictWhere(t, row.key as string, null, row.id),
        },
      });
      if (conflict) {
        return { ok: false, error: { code: "key_conflict" } };
      }
    }
  }
  // Verify the whole target set before writing: a partial update must not
  // commit while the caller is told it failed.
  const targetCount = await tx.$count(
    Link,
    and(
      inArray(Link.id, linkIds),
      eq(Link.organizationId, input.organizationId),
    ),
  );
  if (targetCount !== linkIds.length) {
    return { ok: false, error: { code: "failed" } };
  }
  // Bust pre-edit lookup tags (incl. the old custom-domain tag) as well
  // as post-edit ones, mirroring linkUpdate.
  await revalidateLinks(tx, linkIds);
  const updatedRows = await tx
    .update(Link)
    .set({
      documentId: nextDoc.id,
      linkType: nextPersonal ? "DOCUMENT_PERSONAL_LINK" : "DOCUMENT_LINK",
      ...(nextAllowDownload !== undefined
        ? { allowDownload: nextAllowDownload }
        : {}),
      ...(clearWatermarkFencing
        ? { enableWatermark: false, enableScreenFencing: false }
        : {}),
      ...(clampCustomFields ? { enableCustomFields: false } : {}),
      ...(!resolveEnableSearch(true, nextCtx) ? { enableSearch: false } : {}),
      ...(domainLocked ? { domainId: null } : {}),
      // Same any-save plan strips as update: downgraded paid features
      // must not keep serving from stored values after retarget.
      ...(planLocked("linkSecure")
        ? {
            enableScreenshotProtection: false,
            enableWatermark: false,
            watermarkConfigId: null,
            watermarkConfigJson: undefined,
            enableAllowList: false,
            enableDenyList: false,
            allowList: [] as string[],
            denyList: [] as string[],
          }
        : {}),
      ...(planLocked("linkNotify")
        ? {
            enableNotification: false,
            expiresAt: null,
            enableCustomMetaTag: false,
            ...buildMetaTagFields(
              false,
              undefined,
              undefined,
              undefined,
              undefined,
              true,
            ),
          }
        : {}),
      ...(planLocked("emailAuthenticated")
        ? { emailAuthenticated: false }
        : {}),
      ...(planLocked("screenFencing") ? { enableScreenFencing: false } : {}),
      ...(planLocked("indexFile") ? { enableIndexFile: false } : {}),
      ...(planLocked("documentSearch") ? { enableSearch: false } : {}),
      ...(planLocked("pauseWhenMuted") ? { pauseWhenMuted: false } : {}),
      ...(planLocked("disableSpeedChange")
        ? { disablePlaybackSpeedChange: false }
        : {}),
      ...(planLocked("disableFastForward")
        ? { disableFastForward: false }
        : {}),
      updatedAt: now,
    })
    .where(
      and(
        inArray(Link.id, linkIds),
        eq(Link.organizationId, input.organizationId),
      ),
    )
    .returning();
  await revalidateLinks(tx, linkIds);

  const link = updatedRows.find((row) => row.id === existing.id) ?? null;
  if (!link || updatedRows.length !== linkIds.length) {
    // A row vanished after the pre-check: roll the partial write back.
    throw new ApiError({
      code: "bad_request",
      message: "Unable to change link document",
    });
  }
  if (clampCustomFields) {
    await tx.delete(CustomField).where(inArray(CustomField.linkId, linkIds));
  }

  // Per-link before/after contributions (agreement counted once when it equals the doc): a link whose
  // agreement IS the old doc keeps counting it; one whose agreement IS the new doc must not double-count.
  const deltas = new Map<string, number>();
  const addDelta = (docId: string | null, delta: number) => {
    if (!docId) return;
    deltas.set(docId, (deltas.get(docId) ?? 0) + delta);
  };
  for (const active of activeLinks) {
    const before = new Set<string>();
    if (fromDocumentId) before.add(fromDocumentId);
    if (active.agreementDocumentId) before.add(active.agreementDocumentId);
    const after = new Set<string>([nextDoc.id]);
    if (active.agreementDocumentId) after.add(active.agreementDocumentId);
    for (const docId of before) if (!after.has(docId)) addDelta(docId, -1);
    for (const docId of after) if (!before.has(docId)) addDelta(docId, 1);
  }
  for (const [docId, delta] of deltas) {
    if (delta === 0) deltas.delete(docId);
  }
  if (deltas.size > 0) {
    await bumpDocumentLinkCounts(tx, deltas, input.organizationId);
  }

  const docIds = [
    ...new Set(
      [fromDocumentId, nextDoc.id].filter(
        (id): id is string => typeof id === "string" && id.length > 0,
      ),
    ),
  ];
  const roomNodes =
    docIds.length === 0
      ? []
      : await tx.query.node.findMany({
          columns: { dataRoomId: true },
          where: {
            organizationId: input.organizationId,
            documentId: { in: docIds },
            spaceType: "DATAROOM",
            nodeType: "DOCUMENT",
            status: "active",
          },
        });
  const roomIds = [
    ...new Set(
      roomNodes
        .map((row) => row.dataRoomId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const dispatch = await buildLinkDispatch({
    tx,
    organizationId: input.organizationId,
    action: "retargeted",
    link,
    userId: input.userId,
    updatedFields: [
      "documentId",
      ...(link.linkType !== existing.linkType ? ["linkType"] : []),
      ...(link.allowDownload !== existing.allowDownload
        ? ["allowDownload"]
        : []),
      ...(link.enableWatermark !== existing.enableWatermark
        ? ["enableWatermark"]
        : []),
      ...(link.enableScreenFencing !== existing.enableScreenFencing
        ? ["enableScreenFencing"]
        : []),
      ...(link.enableSearch !== existing.enableSearch ? ["enableSearch"] : []),
      ...(clampCustomFields ? ["enableCustomFields"] : []),
      ...(link.domainId !== existing.domainId ? ["domainId"] : []),
    ],
    extraLinkFields: { previous_document_id: fromDocumentId },
  });

  return {
    ok: true,
    data: {
      link,
      fromDocumentId,
      fromDocumentName,
      toDocumentId: nextDoc.id,
      toDocumentName: nextDoc.name,
      childCount,
      roomIds,
      dispatch,
    },
  };
}
