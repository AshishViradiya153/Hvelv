import "server-only";

import { nanoid } from "nanoid";

import {
  eq,
  inArray,
  type CustomFieldType,
  type DbOrTx,
  type Link as LinkRow,
} from "@hvelv/db";
import { CustomField, Link, LinkTag } from "@hvelv/db/schema";

import { clampLinkFeatures, type PlanFeature } from "@/features/billing";
import { featureAllowed, lockedPlanFeatures } from "@/features/billing/server";
import { isPersonalOnlyDocument } from "@/features/content/server";
import type { RoomActor } from "@/features/datarooms/server";
import { bumpDocumentLinkCount } from "@/features/documents/server";
import { assertAgreementAttachment } from "@/features/links/server/core/agreementAttachment";
import { assertWatermarkConfigWrite } from "@/features/links/server/core/watermarkConfigOwnership";
import {
  agreementDocId,
  buildMetaTagFields,
  watermarkConfigField,
} from "@/features/links/shared/utils/linkUtils.ts";
import { requiresVerifiedEmail, resolveManageEmail } from "@/features/sharing";
import { lockTagsTx } from "@/features/tags/server";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  assertDestination,
  assertGroupRoomCompatible,
  roomHiddenFromActor,
  verifiedDomainIdTx,
  type CollectDestination,
} from "./linkCrudShared";

/** Preloaded source-link permission row (room-copy batching). */
export interface ClonePermissionRow {
  nodeId: string;
  canView: boolean;
  canDownload: boolean;
  pendingReview: boolean;
  node: { id: string; nodeType: string; documentId: string | null };
}

interface DuplicateLinkOverrides {
  name?: string | null | undefined;
  linkType?: LinkRow["linkType"] | undefined;
  parentLinkId?: string | null | undefined;
  allowList?: string[] | undefined;
  denyList?: string[] | undefined;
  key?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  documentId?: string | null | undefined;
  groupId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
  fileRequestNodeId?: string | null | undefined;
  remapFolderId?: ((folderId: string | null) => string | null) | undefined;
  remapDocumentId?: ((documentId: string | null) => string | null) | undefined;
  // Room-copy batching: caller precomputes these once for all links; when
  // set, the per-link derivations below are skipped (single-duplicate
  // path passes none and behaves exactly as before).
  lockedFeatures?: ((feature: PlanFeature) => boolean) | undefined;
  skipCounters?: boolean | undefined;
  skipPendingHides?: boolean | undefined;
  validTagIds?: ReadonlySet<string> | undefined;
  skipTagsInsert?: boolean | undefined;
  skipCustomFieldsInsert?: boolean | undefined;
  existingPermissions?: ClonePermissionRow[] | undefined;
  targetNodesByDoc?: Map<string, string[]> | undefined;
}
type LinkWithCloneRelations = LinkRow & {
  tags?:
    | {
        tagId: string;
      }[]
    | undefined;
  customFields?:
    | Array<{
        type: CustomFieldType;
        identifier: string;
        label: string;
        placeholder: string | null;
        required: boolean;
        options: string[];
      }>
    | undefined;
};
export async function duplicateLinkCore(
  tx: DbOrTx,
  originalLink: LinkWithCloneRelations,
  organizationId: string,
  /** The member copying the link, or `null` for a trusted internal copy. */
  actor: RoomActor,
  overrides: DuplicateLinkOverrides = {},
): Promise<LinkRow> {
  if (
    originalLink.dataRoomId &&
    (await roomHiddenFromActor(originalLink.dataRoomId, actor))
  ) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  let finalLinkType = overrides.linkType ?? originalLink.linkType;
  let duplicateForceDownload = false;
  if (
    finalLinkType !== "FILE_REQUEST_LINK" &&
    finalLinkType !== "DATAROOM_LINK" &&
    originalLink.documentId &&
    !originalLink.dataRoomId
  ) {
    const doc = await tx.query.document.findFirst({
      columns: { downloadOnly: true },
      where: {
        id: originalLink.documentId,
        organizationId,
        status: "active",
      },
    });
    if (doc?.downloadOnly) duplicateForceDownload = true;
    if (!overrides.linkType) {
      finalLinkType = (await isPersonalOnlyDocument(
        tx,
        organizationId,
        originalLink.documentId,
      ))
        ? "DOCUMENT_PERSONAL_LINK"
        : "DOCUMENT_LINK";
    }
  }
  const finalIsCollect = finalLinkType === "FILE_REQUEST_LINK";
  if (finalIsCollect && originalLink.enableAgreement) {
    throw new ApiError({
      code: "bad_request",
      message: "Agreements cannot be attached to collect links.",
    });
  }
  if (finalIsCollect) {
    const canCollect = await featureAllowed(organizationId, "collect");
    if (!canCollect) {
      throw new ApiError({
        code: "exceeded_limit",
        message: "Collect links require the Business Plus plan.",
      });
    }
  }
  const finalAgreementDocumentId = finalIsCollect
    ? null
    : agreementDocId(
        originalLink.enableAgreement ?? false,
        originalLink.agreementDocumentId || undefined,
        true,
      );
  if (!finalIsCollect && originalLink.enableAgreement) {
    if (!finalAgreementDocumentId) {
      throw new ApiError({
        code: "bad_request",
        message: "Please select an agreement",
      });
    }
    await assertAgreementAttachment(
      tx,
      organizationId,
      finalAgreementDocumentId,
      actor,
    );
  }
  const [searchAllowed, canManageUploads, canScreenFencing] = await Promise.all(
    [
      originalLink.enableSearch
        ? featureAllowed(organizationId, "documentSearch")
        : Promise.resolve(false),
      featureAllowed(organizationId, "viewerManagedUploads"),
      originalLink.enableScreenFencing
        ? featureAllowed(organizationId, "screenFencing")
        : Promise.resolve(false),
    ],
  );
  const enableSearch = finalIsCollect ? false : searchAllowed;
  const enableScreenFencing = finalIsCollect
    ? false
    : Boolean(originalLink.enableScreenFencing && canScreenFencing);
  // Clone does not copy section attaches (source link keeps them).
  const requireVerifiedEmail = requiresVerifiedEmail({
    linkType: finalLinkType,
    viewerUploadEnabled: originalLink.viewerUploadEnabled,
  });
  const cloneUploadCapable =
    finalIsCollect ||
    (finalLinkType === "DATAROOM_LINK" && originalLink.viewerUploadEnabled);
  const { viewerManagePermissions, emailProtected, emailAuthenticated } =
    resolveManageEmail(
      cloneUploadCapable && canManageUploads
        ? originalLink.viewerManagePermissions
        : [],
      {
        emailProtected: originalLink.emailProtected,
        emailAuthenticated: originalLink.emailAuthenticated,
      },
      { requireVerifiedEmail },
    );
  const remapFolder =
    overrides.remapFolderId ?? ((folderId: string | null) => folderId);
  const remapDocument =
    overrides.remapDocumentId ?? ((documentId: string | null) => documentId);
  let collectDest: CollectDestination | null = null;
  if (finalIsCollect) {
    const checked = await assertDestination(tx, organizationId, actor, {
      dataRoomId:
        overrides.dataRoomId !== undefined
          ? overrides.dataRoomId
          : originalLink.dataRoomId,
      nodeId:
        overrides.fileRequestNodeId !== undefined
          ? overrides.fileRequestNodeId
          : originalLink.fileRequestNodeId,
      roomNodeId:
        overrides.fileRequestDataRoomNodeId !== undefined
          ? overrides.fileRequestDataRoomNodeId
          : remapFolder(originalLink.fileRequestDataRoomNodeId),
    });
    if (!checked.ok) {
      const message =
        checked.error.code === "collect_room_not_found"
          ? "Data room not found"
          : checked.error.code === "collect_folder_not_in_room"
            ? "Folder not found in the selected data room"
            : checked.error.code === "collect_destination_both"
              ? "Collect link cannot target a room and a library folder"
              : checked.error.code === "collect_room_required"
                ? "A data room is required for this folder"
                : "Folder not found";
      throw new ApiError({
        code:
          checked.error.code === "collect_destination_both" ||
          checked.error.code === "collect_room_required"
            ? "bad_request"
            : "not_found",
        message,
      });
    }
    collectDest = checked.dest;
  }
  {
    const effectiveGroupId =
      overrides.groupId !== undefined
        ? overrides.groupId
        : originalLink.groupId;
    const effectiveRoomId = finalIsCollect
      ? (collectDest?.dataRoomId ?? null)
      : overrides.dataRoomId !== undefined
        ? overrides.dataRoomId
        : originalLink.dataRoomId;
    if (effectiveGroupId) {
      const groupCheck = await assertGroupRoomCompatible(
        tx,
        organizationId,
        effectiveGroupId,
        effectiveRoomId,
      );
      if (!groupCheck.ok) {
        throw new ApiError({
          code:
            groupCheck.error.code === "group_not_found"
              ? "not_found"
              : "bad_request",
          message:
            groupCheck.error.code === "group_not_found"
              ? "Group not found"
              : groupCheck.error.code === "group_archived"
                ? "Group is archived"
                : "Group does not belong to this data room",
        });
      }
    }
  }
  // Clone lands only on a live org-owned domain; stale drops to default.
  const eligibleDomainId = await verifiedDomainIdTx(
    tx,
    organizationId,
    originalLink.domainId,
  );
  // Domain/collect links always carry a minted key (create invariant);
  // an explicit key:null override (invitation children) mints too.
  const finalKey = overrides.key
    ? overrides.key
    : finalIsCollect || eligibleDomainId
      ? nanoid(10).toLowerCase()
      : null;
  const cloneValues = {
    name: overrides.name ?? originalLink.name,
    description: originalLink.description ?? null,
    documentId: finalIsCollect
      ? null
      : overrides.documentId !== undefined
        ? overrides.documentId
        : remapDocument(originalLink.documentId),
    dataRoomId: finalIsCollect
      ? (collectDest?.dataRoomId ?? null)
      : overrides.dataRoomId !== undefined
        ? overrides.dataRoomId
        : originalLink.dataRoomId,
    groupId:
      overrides.groupId !== undefined
        ? overrides.groupId
        : originalLink.groupId,
    linkType: finalLinkType,
    audienceType: originalLink.audienceType,
    key: finalKey,
    parentLinkId: overrides.parentLinkId ?? null,
    emailProtected,
    emailAuthenticated,
    allowDownload: finalIsCollect
      ? false
      : duplicateForceDownload || originalLink.allowDownload,
    enableNotification: originalLink.enableNotification,
    enableEmbed: finalIsCollect ? false : originalLink.enableEmbed,
    password: originalLink.password || null,
    enableScreenshotProtection: finalIsCollect
      ? false
      : originalLink.enableScreenshotProtection,
    enableScreenFencing,
    enableSearch,
    // A past expiry would make the clone dead on arrival; drop it.
    expiresAt:
      originalLink.expiresAt && originalLink.expiresAt.getTime() > Date.now()
        ? originalLink.expiresAt
        : null,
    allowList: overrides.allowList ?? originalLink.allowList ?? [],
    denyList: overrides.denyList ?? originalLink.denyList ?? [],
    enableAllowList: originalLink.enableAllowList ?? false,
    enableDenyList:
      (overrides.denyList ?? originalLink.denyList ?? []).length > 0
        ? (originalLink.enableDenyList ?? false)
        : false,
    isArchived: false,
    isActive: true,
    enableCustomMetaTag: originalLink.enableCustomMetaTag ?? false,
    ...buildMetaTagFields(
      originalLink.enableCustomMetaTag ?? false,
      originalLink.metaTitle || undefined,
      originalLink.metaDescription || undefined,
      originalLink.metaImage || undefined,
      originalLink.metaFavicon || undefined,
      true,
    ),
    enableAgreement: finalIsCollect
      ? false
      : (originalLink.enableAgreement ?? false),
    agreementDocumentId: finalIsCollect ? null : finalAgreementDocumentId,
    enableWatermark: finalIsCollect
      ? false
      : (originalLink.enableWatermark ?? false),
    watermarkConfigId: watermarkConfigField(
      finalIsCollect ? false : (originalLink.enableWatermark ?? false),
      originalLink.watermarkConfigId || undefined,
      true,
    ),
    watermarkConfigJson:
      !finalIsCollect &&
      originalLink.enableWatermark &&
      originalLink.watermarkConfigJson
        ? originalLink.watermarkConfigJson
        : undefined,
    pauseWhenMuted: originalLink.pauseWhenMuted ?? false,
    disablePlaybackSpeedChange:
      originalLink.disablePlaybackSpeedChange ?? false,
    disableFastForward: originalLink.disableFastForward ?? false,
    brandKitId: originalLink.brandKitId ?? null,
    organizationId,
    domainId: eligibleDomainId,
    fileRequestNodeId: finalIsCollect ? (collectDest?.nodeId ?? null) : null,
    fileRequestDataRoomNodeId: finalIsCollect
      ? (collectDest?.roomNodeId ?? null)
      : finalLinkType === "DATAROOM_LINK" && originalLink.viewerUploadEnabled
        ? remapFolder(originalLink.fileRequestDataRoomNodeId)
        : null,
    viewerUploadEnabled:
      finalLinkType === "DATAROOM_LINK"
        ? originalLink.viewerUploadEnabled
        : false,
    viewerFolderUploadEnabled: cloneUploadCapable
      ? originalLink.viewerFolderUploadEnabled
      : false,
    viewerManagePermissions: cloneUploadCapable ? viewerManagePermissions : [],
    dataroomNewContentPermissionPolicy:
      finalLinkType === "DATAROOM_LINK"
        ? originalLink.dataroomNewContentPermissionPolicy
        : null,
    enableIndexFile: originalLink.enableIndexFile ?? false,
  };
  // A clone must not resurrect paid link features after a downgrade: run the
  // copied row through the same clamp as create/update (single write path).
  const clamped = clampLinkFeatures(
    cloneValues,
    overrides.lockedFeatures ?? (await lockedPlanFeatures(organizationId)),
    { dataroomLink: Boolean(cloneValues.dataRoomId) && !finalIsCollect },
  );
  if (!clamped.enableAgreement) clamped.agreementDocumentId = null;
  if (!clamped.enableAllowList) {
    clamped.enableAllowList = false;
    clamped.allowList = [];
  }
  if (!clamped.enableDenyList) {
    clamped.enableDenyList = false;
    clamped.denyList = [];
  }
  if (!clamped.enableCustomMetaTag) {
    Object.assign(
      clamped,
      buildMetaTagFields(
        false,
        undefined,
        undefined,
        undefined,
        undefined,
        true,
      ),
    );
  }
  if (!clamped.enableWatermark) {
    clamped.watermarkConfigId = null;
    clamped.watermarkConfigJson = undefined;
  }
  await assertWatermarkConfigWrite(
    tx,
    organizationId,
    !finalIsCollect && clamped.enableWatermark,
    clamped.watermarkConfigId ?? undefined,
  );
  const [link] = await tx.insert(Link).values(clamped).returning();
  if (!link) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to clone link",
    });
  }
  if (!overrides.skipCounters) {
    if (link.documentId) {
      await bumpDocumentLinkCount(tx, link.documentId, 1, organizationId);
    }
    if (
      link.agreementDocumentId &&
      link.agreementDocumentId !== link.documentId
    ) {
      await bumpDocumentLinkCount(
        tx,
        link.agreementDocumentId,
        1,
        organizationId,
      );
    }
  }
  const existingPermissions =
    overrides.existingPermissions ??
    (await tx.query.nodePermission.findMany({
      columns: {
        nodeId: true,
        canView: true,
        canDownload: true,
        pendingReview: true,
      },
      where: { ownerType: "LINK", linkId: originalLink.id },
      with: {
        node: {
          columns: { id: true, nodeType: true, documentId: true },
        },
      },
    }));
  if (existingPermissions.length > 0) {
    const targetDataRoomId = overrides.dataRoomId ?? originalLink.dataRoomId;
    // Remap source node ids into the target room: folders by identity map,
    // documents by remapped document id fanned out to the new placements.
    // Batch callers pass the shared target map and skip the re-derivation.
    const remappedDocIds = overrides.targetNodesByDoc
      ? []
      : [
          ...new Set(
            existingPermissions
              .filter(
                (existingPermission) =>
                  existingPermission.node.nodeType === "DOCUMENT" &&
                  existingPermission.node.documentId,
              )
              .map((p) => remapDocument(p.node.documentId))
              .filter((id): id is string => !!id),
          ),
        ];
    let targetNodesByDoc = overrides.targetNodesByDoc;
    if (!targetNodesByDoc) {
      const targetDocNodes =
        targetDataRoomId && remappedDocIds.length > 0
          ? await tx.query.node.findMany({
              columns: { id: true, documentId: true },
              where: {
                RAW: (t) =>
                  andAll(
                    eq(t.dataRoomId, targetDataRoomId),
                    eq(t.spaceType, "DATAROOM"),
                    eq(t.nodeType, "DOCUMENT"),
                    eq(t.status, "active"),
                    inArray(t.documentId, remappedDocIds),
                  ),
              },
            })
          : [];
      targetNodesByDoc = new Map<string, string[]>();
      for (const n of targetDocNodes) {
        if (!n.documentId) continue;
        const list = targetNodesByDoc.get(n.documentId) ?? [];
        list.push(n.id);
        targetNodesByDoc.set(n.documentId, list);
      }
    }
    const remappedOps: Array<{
      nodeIds: string[];
      canView: boolean;
      canDownload: boolean;
      pendingReview: boolean;
    }> = [];
    for (const p of existingPermissions) {
      const nodeType = p.node.nodeType;
      if (nodeType === "FOLDER") {
        const targetId = remapFolder(p.nodeId);
        if (targetId) {
          remappedOps.push({
            nodeIds: [targetId],
            canView: p.canView,
            canDownload: p.canDownload,
            pendingReview: p.pendingReview,
          });
        }
      } else if (nodeType === "DOCUMENT" && p.node.documentId) {
        const newDocId = remapDocument(p.node.documentId);
        const targetIds = newDocId
          ? (targetNodesByDoc.get(newDocId) ?? [])
          : [];
        if (targetIds.length > 0) {
          remappedOps.push({
            nodeIds: targetIds,
            canView: p.canView,
            canDownload: p.canDownload,
            pendingReview: p.pendingReview,
          });
        }
      }
    }
    if (remappedOps.length > 0) {
      const { writeNodePermissions } =
        await import("@/features/sharing/server");
      await writeNodePermissions(
        tx,
        { ownerType: "LINK", linkId: link.id },
        remappedOps,
      );
    }
  }
  if (
    !overrides.skipPendingHides &&
    link.linkType === "DATAROOM_LINK" &&
    link.dataRoomId
  ) {
    const { seedPendingHidesForLink } =
      await import("@/features/sharing/server");
    await seedPendingHidesForLink(tx, {
      linkId: link.id,
      dataRoomId: link.dataRoomId,
    });
  }
  if (originalLink.tags?.length) {
    // Revalidate under lock like create: a tag deleted since the source
    // link loaded must not FK-fail the whole duplicate (skip missing).
    const copiedIds = [...new Set(originalLink.tags.map((lt) => lt.tagId))];
    let validIds: string[];
    if (overrides.validTagIds) {
      const allowed = overrides.validTagIds;
      validIds = copiedIds.filter((tagId) => allowed.has(tagId));
    } else {
      const found = new Set(await lockTagsTx(tx, organizationId, copiedIds));
      validIds = copiedIds.filter((tagId) => found.has(tagId));
    }
    if (validIds.length > 0 && !overrides.skipTagsInsert) {
      await tx
        .insert(LinkTag)
        .values(validIds.map((tagId) => ({ linkId: link.id, tagId })));
    }
  }
  if (originalLink.customFields?.length && !overrides.skipCustomFieldsInsert) {
    await tx.insert(CustomField).values(
      originalLink.customFields.map((field, index) => ({
        linkId: link.id,
        type: field.type,
        identifier: field.identifier,
        label: field.label,
        placeholder: field.placeholder,
        required: field.required,
        options: field.options,
        orderIndex: index,
      })),
    );
  }
  return link;
}
