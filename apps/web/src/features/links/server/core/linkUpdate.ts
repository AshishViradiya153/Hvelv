import { emit, notifyLinkDisabled } from "@/features/notifications/server";
import { assertTagsInOrgTx } from "@/features/tags/server";
import { defined } from "@/lib/defined";

import "server-only";

import { waitUntil } from "@vercel/functions";
import { nanoid } from "nanoid";

import { afterCommit, eq, type DbOrTx, type Link as LinkRow } from "@hvelv/db";
import { CustomField, Link, LinkTag } from "@hvelv/db/schema";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";
import {
  accessListConflicts,
  uniqAccessItems,
} from "@hvelv/shared/lib/accessList";

import {
  clampLinkFeatures,
  linkDomainFeature,
  linkFeatClampPatch,
} from "@/features/billing";
import { featureAllowed, lockedPlanFeatures } from "@/features/billing/server";
import {
  advisoryXactLock,
  isPersonalOnlyDocument,
} from "@/features/content/server";
import type { DataroomNewContentPolicy } from "@/features/datarooms/server";
import { bumpDocumentLinkCounts } from "@/features/documents/server";
import { assertAgreementAttachment } from "@/features/links/server/core/agreementAttachment";
import { resolveBrandKitIdInTx } from "@/features/links/server/core/brandKitOwnership";
import {
  buildLinkDispatch,
  deriveUpdateAction,
} from "@/features/links/server/core/linkDispatch";
import { checkMetaImages } from "@/features/links/server/core/metaImageValidation";
import { protectionDiffError } from "@/features/links/server/core/protectionFields";
import { assertWatermarkConfigWrite } from "@/features/links/server/core/watermarkConfigOwnership";
import { revalidateLinks } from "@/features/links/server/status/cacheTags";
import type { LinkWriteFields } from "@/features/links/shared/linkWriteFields";
import { coupleEmailAccess } from "@/features/links/shared/status/emailAccessCoupling";
import { normalizeLinkDescription } from "@/features/links/shared/status/linkDescription.ts";
import {
  isReservedKeyGlobal,
  isReservedLinkSlug,
  processSlug,
} from "@/features/links/shared/utils/linkSlugValidation.ts";
import {
  agreementDocId,
  buildCustomFields,
  buildMetaTagFields,
  type WatermarkConfig,
} from "@/features/links/shared/utils/linkUtils.ts";
import {
  hasDualUpdateModes,
  normalizeFolderId,
  normalizeManagePerms,
  requiresVerifiedEmail,
  type ManagePerm,
} from "@/features/sharing";
import { resolveLinkNewContentPolicy } from "@/features/sharing/server";
import { policyHash } from "@/features/viewer/server";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { claimRowVersion, VERSIONED } from "@/lib/api/rowVersion";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

import {
  activeRoomFolderInTx,
  assertDestination,
  assertGroupRoomCompatible,
  diffUpdatedLinkFields,
  linkKeyConflictWhere,
  linkKeyLockKey,
  parseLinkExpiry,
  roomHiddenFromActor,
  verifiedDomainIdTx,
  type CollectDestination,
  type LinkCrudOutcome,
} from "./linkCrudShared";

/* Update input: undefined fields stay unchanged. Derived from shared
 * fragments with core-only deltas (parsed allow/deny string[], core flag
 * names, watermarkConfigJson, ManagePerm[]). */
export interface UpdateLinkCoreInput extends Omit<
  LinkWriteFields,
  | "allowList"
  | "denyList"
  | "enableCustomMetaTag"
  | "enableCustomFields"
  | "password"
  | "agreementId"
  | "watermarkConfigId"
  | "watermarkText"
  | "watermarkImage"
  | "watermarkIsTiled"
  | "watermarkPosition"
  | "watermarkRotation"
  | "watermarkColor"
  | "watermarkFontSize"
  | "watermarkOpacity"
  | "watermarkFontFamily"
  | "watermarkApplyOn"
  | "enablePassword"
> {
  name?: string | undefined;
  description?: string | null | undefined;
  key?: string | undefined;
  isActive?: boolean | undefined;
  isArchived?: boolean | undefined;
  linkType?:
    | "DOCUMENT_LINK"
    | "DATAROOM_LINK"
    | "DOCUMENT_PERSONAL_LINK"
    | "FILE_REQUEST_LINK"
    | undefined;
  password?: string | null | undefined;
  allowList?: string[] | undefined;
  denyList?: string[] | undefined;
  enableCustomMetaTag?: boolean | undefined;
  enableEmbed?: boolean | undefined;
  agreementId?: string | null | undefined;
  watermarkConfigId?: string | null | undefined;
  watermarkConfigJson?: WatermarkConfig | undefined;
  audienceType?: "GENERAL" | "GROUP" | "TEAM" | undefined;
  groupId?: string | null | undefined;
  domainId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  customFieldsEnabled?: boolean | undefined;
  // Applied only when linkType is FILE_REQUEST_LINK.
  fileRequestDataRoomId?: string | null | undefined;
  fileRequestNodeId?: string | null | undefined;
  fileRequestDataRoomNodeId?: string | null | undefined;
  viewerFolderUploadEnabled?: boolean | undefined;
  viewerManagePermissions?: ManagePerm[] | undefined;
  viewerUploadEnabled?: boolean | undefined;
  viewerUploadRoomFolderId?: string | null | undefined;
  /** Dataroom links: board sections for the viewer Tasks tab (M:N). */
  boardSectionIds?: string[] | null | undefined;
  dataroomNewContentPermissionPolicy?:
    DataroomNewContentPolicy | null | undefined;
}

interface UpdateLinkCoreContext {
  organizationId: string;
  userId: string;
  scope: "ALL" | "SHARED";
  dataroomIds?: string[] | null | undefined;
  linkIds?: string[] | null | undefined;
  /** Row version from the caller's `If-Match`; a moved row fails 412. */
  ifMatch?: number | null | undefined;
  /** links:protection holders skip the under-lock protection diff gate. */
  canManageProtection?: boolean | undefined;
  planFeatures?:
    | {
        viewerManagedUploads?: boolean | undefined;
        screenFencing?: boolean | undefined;
        collectUploads?: boolean | undefined;
      }
    | undefined;
}
interface UpdatedLinkCore {
  link: LinkRow;
  dispatch: Dispatch | null;
  updatedFields: string[] | undefined;
  policyChanged: boolean;
}

function resolveEmailProtection(
  input: Pick<
    UpdateLinkCoreInput,
    "emailProtected" | "emailAuthenticated" | "enableNotification"
  >,
  existing: {
    emailProtected: boolean;
    emailAuthenticated: boolean;
    enableNotification: boolean;
  },
  forced: {
    emailProtected?: boolean | undefined;
    emailAuthenticated?: boolean | undefined;
  } = {},
): {
  emailProtected: boolean;
  emailAuthenticated: boolean;
  enableNotification: boolean;
} | null {
  const protectionTouched = input.emailProtected !== undefined;
  const authenticationTouched = input.emailAuthenticated !== undefined;
  if (
    !protectionTouched &&
    !authenticationTouched &&
    input.enableNotification === undefined &&
    forced.emailProtected === undefined &&
    forced.emailAuthenticated === undefined
  ) {
    return null;
  }
  // Couple from the stored triple with client-explicit values only:
  // passing existing values as explicit would let a stored
  // enableNotification=true veto an explicit emailProtected=false.
  const coupled = coupleEmailAccess(existing, {
    emailProtected: forced.emailProtected ?? input.emailProtected,
    emailAuthenticated: forced.emailAuthenticated ?? input.emailAuthenticated,
    enableNotification: input.enableNotification,
  });
  return {
    emailProtected: coupled.emailProtected,
    emailAuthenticated: coupled.emailAuthenticated,
    enableNotification: coupled.enableNotification,
  };
}

export async function updateLinkCore(
  tx: DbOrTx,
  linkId: string,
  input: UpdateLinkCoreInput,
  context: UpdateLinkCoreContext,
): Promise<LinkCrudOutcome<UpdatedLinkCore>> {
  const { organizationId } = context;
  // The archive counter is a read-modify-write over the link row: without
  // this lock two concurrent updates apply the same delta twice.
  await advisoryXactLock(tx, `link:update:${organizationId}:${linkId}`);
  await claimRowVersion(
    tx,
    VERSIONED.link,
    linkId,
    organizationId,
    context.ifMatch,
  );
  const existingLink = await tx.query.Link.findFirst({
    columns: {
      id: true,
      name: true,
      description: true,
      key: true,
      isActive: true,
      isArchived: true,
      domainId: true,
      linkType: true,
      documentId: true,
      dataRoomId: true,
      fileRequestNodeId: true,
      fileRequestDataRoomNodeId: true,
      viewerFolderUploadEnabled: true,
      viewerManagePermissions: true,
      allowDownload: true,
      expiresAt: true,
      enableAgreement: true,
      agreementDocumentId: true,
      emailProtected: true,
      emailAuthenticated: true,
      password: true,
      allowList: true,
      denyList: true,
      enableAllowList: true,
      enableDenyList: true,
      enableNotification: true,
      enableScreenshotProtection: true,
      enableScreenFencing: true,
      enableSearch: true,
      enableWatermark: true,
      enableCustomMetaTag: true,
      enableEmbed: true,
      audienceType: true,
      groupId: true,
      viewerUploadEnabled: true,
      metaTitle: true,
      metaDescription: true,
      metaImage: true,
      metaFavicon: true,
      watermarkConfigId: true,
      watermarkConfigJson: true,
      enableIndexFile: true,
      pauseWhenMuted: true,
      disablePlaybackSpeedChange: true,
      disableFastForward: true,
      brandKitId: true,
    },
    where: { id: linkId, organizationId },
  });
  if (!existingLink) {
    return { ok: false, error: { code: "link_not_found" } };
  }
  // Normalize access lists like create does (trim/dedupe, drop wildcards and
  // malformed entries) and reject allow∩deny conflicts at save time.
  const normalizedAllowList =
    input.allowList !== undefined
      ? uniqAccessItems(input.allowList)
      : undefined;
  const normalizedDenyList =
    input.denyList !== undefined ? uniqAccessItems(input.denyList) : undefined;
  // The enable flag is authoritative: disabling clears hidden stored entries.
  const nextAllowList =
    input.enableAllowList === false ? [] : normalizedAllowList;
  const nextDenyList = input.enableDenyList === false ? [] : normalizedDenyList;
  const nextEnableAllowList =
    input.enableAllowList ??
    (normalizedAllowList !== undefined
      ? normalizedAllowList.length > 0
      : undefined);
  const nextEnableDenyList =
    input.enableDenyList ??
    (normalizedDenyList !== undefined
      ? normalizedDenyList.length > 0
      : undefined);
  if (
    normalizedAllowList !== undefined ||
    normalizedDenyList !== undefined ||
    input.enableAllowList !== undefined ||
    input.enableDenyList !== undefined
  ) {
    const effectiveEnableAllow =
      nextEnableAllowList ?? existingLink.enableAllowList;
    const effectiveEnableDeny =
      nextEnableDenyList ?? existingLink.enableDenyList;
    if (effectiveEnableAllow && effectiveEnableDeny) {
      const conflicts = accessListConflicts(
        (normalizedAllowList ?? existingLink.allowList ?? []).join(", "),
        (normalizedDenyList ?? existingLink.denyList ?? []).join(", "),
      );
      if (conflicts.length > 0) {
        return {
          ok: false,
          error: {
            code: "validation_failed",
            message:
              "Allow list and deny list cannot contain the same addresses",
          },
        } as const;
      }
    }
  }
  const metaCheck = checkMetaImages(
    input.metaImage,
    input.metaFavicon,
    organizationId,
  );
  if (!metaCheck.ok) {
    return {
      ok: false,
      error: { code: metaCheck.code, message: metaCheck.message },
    };
  }
  // Same gate as create: the new room must be in this org and visible to the actor.
  const nextRoomId = input.dataRoomId || null;
  if (
    nextRoomId &&
    context.dataroomIds &&
    !context.dataroomIds.includes(nextRoomId)
  ) {
    return { ok: false, error: { code: "room_not_found" } };
  }
  if (nextRoomId && nextRoomId !== existingLink.dataRoomId) {
    const room = await tx.query.dataRoom.findFirst({
      columns: { id: true },
      where: { id: nextRoomId, organizationId },
    });
    if (
      !room ||
      (await roomHiddenFromActor(room.id, {
        userId: context.userId,
        scope: context.scope,
      }))
    ) {
      return { ok: false, error: { code: "room_not_found" } };
    }
  }
  // Download-only documents force allowDownload on every update path, and
  // DOCUMENT_* types re-derive from current placements when unchosen.
  const rawEffectiveLinkType = input.linkType ?? existingLink.linkType;
  let forcedAllowDownload: boolean | undefined;
  let derivedPersonalLinkType:
    "DOCUMENT_LINK" | "DOCUMENT_PERSONAL_LINK" | undefined;
  if (
    rawEffectiveLinkType !== "FILE_REQUEST_LINK" &&
    existingLink.documentId &&
    !existingLink.dataRoomId
  ) {
    const doc = await tx.query.document.findFirst({
      columns: { downloadOnly: true },
      where: {
        id: existingLink.documentId,
        organizationId,
        status: "active",
      },
    });
    if (doc?.downloadOnly) forcedAllowDownload = true;
    derivedPersonalLinkType = (await isPersonalOnlyDocument(
      tx,
      organizationId,
      existingLink.documentId,
    ))
      ? "DOCUMENT_PERSONAL_LINK"
      : "DOCUMENT_LINK";
  }
  const actor = {
    userId: context.userId,
    scope: context.scope,
  };
  // The room this link opens, or a collect link's destination.
  if (
    existingLink.dataRoomId &&
    (await roomHiddenFromActor(existingLink.dataRoomId, actor))
  ) {
    return { ok: false, error: { code: "link_not_found" } };
  }
  const canCollect =
    context.planFeatures?.collectUploads ??
    (await featureAllowed(organizationId, "collect"));
  // The plan decides which link features may be persisted - same clamp the link settings form
  // applies. A gated flag that arrives from an API caller is turned off instead of being written.
  const effectiveLinkType =
    input.linkType ?? derivedPersonalLinkType ?? existingLink.linkType;
  const isFileRequest = effectiveLinkType === "FILE_REQUEST_LINK";
  // Authorize the document under the *effective* post-update type: a row can
  // hold both ids, and converting it back to a document link must not expose a
  // document the actor cannot access.
  if (
    existingLink.documentId &&
    (effectiveLinkType === "DOCUMENT_LINK" ||
      effectiveLinkType === "DOCUMENT_PERSONAL_LINK")
  ) {
    const linkedDocument = await tx.query.document.findFirst({
      columns: { ownerId: true },
      where: {
        id: existingLink.documentId,
        organizationId,
        status: "active",
      },
    });
    try {
      await assertDocumentAccess(organizationId, existingLink.documentId, {
        userId: context.userId,
        scope: context.scope,
        document: linkedDocument,
        dbOrTx: tx,
      });
    } catch {
      return { ok: false, error: { code: "link_not_found" } };
    }
  }
  // Conversion gate (mirrors create): turning a non-collect link INTO a
  // collect link requires the plan feature; editing an existing collect
  // link after downgrade stays allowed (destination edits clamp as before).
  if (
    isFileRequest &&
    existingLink.linkType !== "FILE_REQUEST_LINK" &&
    !canCollect
  ) {
    return {
      ok: false,
      error: {
        code: "plan_feature_unavailable",
        message: "Collect links require the Business Plus plan.",
      },
    };
  }
  const effectiveDataRoomId =
    input.dataRoomId !== undefined ? input.dataRoomId : existingLink.dataRoomId;
  if (effectiveLinkType === "DATAROOM_LINK" && !effectiveDataRoomId) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "DATAROOM_LINK requires dataroomId",
      },
    };
  }
  if (
    (effectiveLinkType === "DOCUMENT_LINK" ||
      effectiveLinkType === "DOCUMENT_PERSONAL_LINK") &&
    !existingLink.documentId
  ) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "Document link types require a document",
      },
    };
  }
  if (
    input.dataRoomId !== undefined &&
    (effectiveLinkType === "DOCUMENT_LINK" ||
      effectiveLinkType === "DOCUMENT_PERSONAL_LINK")
  ) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "dataRoomId requires a dataroom link",
      },
    };
  }
  if (isFileRequest && input.dataRoomId && !input.fileRequestDataRoomId) {
    input = { ...input, fileRequestDataRoomId: input.dataRoomId };
  }
  if (
    isFileRequest &&
    (input.enableAgreement === true ||
      (input.linkType !== undefined &&
        input.linkType !== existingLink.linkType &&
        (input.enableAgreement ?? existingLink.enableAgreement ?? false)))
  ) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "Agreements cannot be attached to collect links.",
      },
    };
  }
  const planLocked = await lockedPlanFeatures(organizationId);
  // Axis from the effective type: converting doc->room must not keep a
  // doc-plan domain under the cheaper gate.
  const isDataroomDomainAxis =
    effectiveLinkType === "DATAROOM_LINK" && !isFileRequest;
  input = clampLinkFeatures(input, planLocked, {
    dataroomLink: isDataroomDomainAxis,
  });
  if (planLocked("pauseWhenMuted")) input.pauseWhenMuted = false;
  if (planLocked("disableSpeedChange"))
    input.disablePlaybackSpeedChange = false;
  if (planLocked("disableFastForward")) input.disableFastForward = false;
  const agreementPlanLocked = planLocked("oneClickNda");
  // Same any-save strip rule for the remaining clamp fields: a downgrade
  // must not leave paid features serving until each key is re-sent.
  const securePlanLocked = planLocked("linkSecure");
  const notifyPlanLocked = planLocked("linkNotify");
  const emailAuthenticatedPlanLocked = planLocked("emailAuthenticated");
  const fencingPlanLocked = planLocked("screenFencing");
  const indexFilePlanLocked = planLocked("indexFile");
  const searchPlanLocked = planLocked("documentSearch");
  const effectiveEnableAgreement = agreementPlanLocked
    ? false
    : (input.enableAgreement ?? existingLink.enableAgreement ?? false);
  if (isFileRequest && effectiveEnableAgreement) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "Agreements cannot be attached to collect links.",
      },
    };
  }
  // Never persists below BusinessPlus, even if a caller skips the clamp.
  if (input.enableScreenFencing) {
    const allowed =
      context.planFeatures?.screenFencing ??
      (await featureAllowed(organizationId, "screenFencing"));
    if (!allowed) {
      input = { ...input, enableScreenFencing: false };
    }
  }
  // Protection diff runs on the clamped values: a downgraded org's form still
  // submits plan-locked fields, and a user with links:edit but without
  // links:protection must not 403 on fields this save cannot change anyway.
  if (context.canManageProtection !== true) {
    const planDecidedFields = new Set(
      Object.keys(
        linkFeatClampPatch(planLocked, { dataroomLink: isDataroomDomainAxis }),
      ),
    );
    if (securePlanLocked) {
      // The secure strip below overwrites these regardless of the input.
      for (const field of [
        "allowList",
        "denyList",
        "watermarkConfigId",
        "watermarkConfigJson",
      ]) {
        planDecidedFields.add(field);
      }
    }
    const protectionInput: Record<string, unknown> = {};
    for (const [field, value] of Object.entries({
      ...input,
      ...(nextEnableAllowList !== undefined
        ? { enableAllowList: nextEnableAllowList }
        : {}),
      ...(nextEnableDenyList !== undefined
        ? { enableDenyList: nextEnableDenyList }
        : {}),
    })) {
      if (!planDecidedFields.has(field)) protectionInput[field] = value;
    }
    const protectionError = await protectionDiffError({
      input: protectionInput,
      existingLink: { ...existingLink },
      linkId,
      tx,
    });
    if (protectionError) return { ok: false, error: protectionError };
  }
  const isDataroomUploadEdit =
    effectiveLinkType === "DATAROOM_LINK" &&
    Boolean(input.viewerUploadEnabled ?? existingLink.viewerUploadEnabled);
  // Dataroom viewer-upload requires the collect entitlement (mirrors
  // create's canViewerUpload clamp); without it the toggle writes false.
  const effectiveViewerUploadToggle = canCollect
    ? input.viewerUploadEnabled
    : false;
  if (
    (isFileRequest || isDataroomUploadEdit) &&
    input.viewerManagePermissions &&
    hasDualUpdateModes(input.viewerManagePermissions)
  ) {
    return {
      ok: false,
      error: {
        code: "bad_request",
        message: "Replace and version cannot both be enabled.",
      },
    };
  }
  // Same rule as create; skipped when no perms are submitted.
  let manageInput: ManagePerm[] | undefined;
  if (input.viewerManagePermissions !== undefined) {
    manageInput = normalizeManagePerms(input.viewerManagePermissions);
    if (manageInput.length > 0) {
      const canManageUploads =
        context.planFeatures?.viewerManagedUploads ??
        (await featureAllowed(organizationId, "viewerManagedUploads"));
      if (!canManageUploads) manageInput = [];
    }
  }
  // Locked plan strips on any save; explicit null clears; omitted keeps.
  const domainPlanLocked = planLocked(linkDomainFeature(isDataroomDomainAxis));
  const slugPlanLocked = planLocked("linkSlug");
  const effectiveDomainId = domainPlanLocked
    ? null
    : input.domainId !== undefined
      ? input.domainId
      : existingLink.domainId;
  const domainChanged = effectiveDomainId !== existingLink.domainId;
  if (
    domainChanged &&
    effectiveDomainId &&
    !(await verifiedDomainIdTx(tx, organizationId, effectiveDomainId))
  ) {
    return { ok: false, error: { code: "domain_not_found_or_unverified" } };
  }
  // A plan-locked slug must not rotate the stored key: collect URLs already
  // shared keep working, and a fresh key is minted only when the row has none.
  let linkKey: string | null = existingLink.key || null;
  let shouldWriteKey = false;
  if (!slugPlanLocked && input.key !== undefined) {
    shouldWriteKey = true;
    const trimmed = input.key.trim() || "";
    if (!trimmed) {
      linkKey = null;
    } else if (!domainChanged && existingLink.key === trimmed) {
      linkKey = existingLink.key || null;
    } else {
      const processedKey = processSlug(trimmed);
      if (processedKey === null) {
        return { ok: false, error: { code: "invalid_key_format" } };
      }
      if (isReservedKeyGlobal(processedKey)) {
        return {
          ok: false,
          error: { code: "reserved_path", key: processedKey },
        };
      }
      if (isReservedLinkSlug(processedKey)) {
        return {
          ok: false,
          error: { code: "reserved_key", key: processedKey },
        };
      }
      await advisoryXactLock(
        tx,
        linkKeyLockKey(effectiveDomainId, processedKey),
      );
      const existingLinkWithKey = await tx.query.Link.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            defined(
              linkKeyConflictWhere(t, processedKey, effectiveDomainId, linkId),
            ),
        },
      });
      if (existingLinkWithKey) {
        return {
          ok: false,
          error: { code: "link_already_exists", key: processedKey },
        };
      }
      linkKey = processedKey;
    }
  } else if (domainChanged && linkKey) {
    await advisoryXactLock(
      tx,
      linkKeyLockKey(effectiveDomainId, defined(linkKey)),
    );
    const existingLinkWithKey = await tx.query.Link.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          defined(
            linkKeyConflictWhere(
              t,
              defined(linkKey),
              effectiveDomainId,
              linkId,
            ),
          ),
      },
    });
    if (existingLinkWithKey) {
      return {
        ok: false,
        error: { code: "link_already_exists", key: linkKey },
      };
    }
  }
  if ((isFileRequest || effectiveDomainId) && !linkKey) {
    linkKey = nanoid(10).toLowerCase();
    shouldWriteKey = true;
  }
  const finalAgreementDocumentId = agreementDocId(
    effectiveEnableAgreement,
    input.agreementId !== undefined
      ? input.agreementId
      : (existingLink.agreementDocumentId ?? undefined),
    true,
  );
  if (effectiveEnableAgreement) {
    if (!finalAgreementDocumentId) {
      return {
        ok: false,
        error: { code: "bad_request", message: "Please select an agreement" },
      };
    }
    await assertAgreementAttachment(
      tx,
      organizationId,
      finalAgreementDocumentId,
      {
        userId: context.userId,
        scope: context.scope,
        requirePageReadiness:
          finalAgreementDocumentId !== existingLink.agreementDocumentId ||
          !existingLink.enableAgreement,
      },
    );
  }
  let collectDest: CollectDestination | null = null;
  if (isFileRequest) {
    const typeSwitching =
      input.linkType !== undefined && input.linkType !== existingLink.linkType;
    const destTouched =
      typeSwitching ||
      input.fileRequestDataRoomId !== undefined ||
      input.fileRequestNodeId !== undefined ||
      input.fileRequestDataRoomNodeId !== undefined;
    const checked = await assertDestination(
      tx,
      organizationId,
      actor,
      {
        dataRoomId: destTouched
          ? (input.fileRequestDataRoomId ?? null)
          : (existingLink.dataRoomId ?? null),
        nodeId: destTouched
          ? (input.fileRequestNodeId ?? null)
          : (existingLink.fileRequestNodeId ?? null),
        roomNodeId: destTouched
          ? (input.fileRequestDataRoomNodeId ?? null)
          : (existingLink.fileRequestDataRoomNodeId ?? null),
      },
      context.dataroomIds,
    );
    if (!checked.ok) return { ok: false, error: checked.error };
    collectDest = checked.dest;
  }
  let dataroomUploadFolder: string | null | undefined;
  const dataroomUploadOn =
    effectiveLinkType === "DATAROOM_LINK" &&
    Boolean(input.viewerUploadEnabled ?? existingLink.viewerUploadEnabled);
  const uploadToggleTouched = input.viewerUploadEnabled !== undefined;
  if (dataroomUploadOn && input.viewerUploadRoomFolderId !== undefined) {
    dataroomUploadFolder = normalizeFolderId(input.viewerUploadRoomFolderId);
    if (dataroomUploadFolder) {
      const targetRoomId = input.dataRoomId ?? existingLink.dataRoomId;
      const folder = targetRoomId
        ? await activeRoomFolderInTx(tx, dataroomUploadFolder, targetRoomId)
        : null;
      if (!folder)
        return { ok: false, error: { code: "collect_folder_not_in_room" } };
    }
  }
  const dataroomChanged = effectiveDataRoomId !== existingLink.dataRoomId;
  // Old-room attaches must not survive a room retarget (input wins, then []).
  const hasBoardSections =
    input.boardSectionIds !== undefined
      ? (input.boardSectionIds?.length ?? 0) > 0
      : !dataroomChanged &&
        effectiveLinkType === "DATAROOM_LINK" &&
        (await (
          await import("@/features/datarooms/server")
        ).linkHasSection(linkId, tx));
  const effectiveAudience = input.audienceType ?? existingLink.audienceType;
  const effectiveGroupId =
    input.groupId !== undefined ? input.groupId : existingLink.groupId;
  const forceEmailAccess =
    requiresVerifiedEmail({
      linkType: effectiveLinkType,
      viewerUploadEnabled:
        input.viewerUploadEnabled ?? existingLink.viewerUploadEnabled,
      hasBoardSections,
    }) ||
    effectiveAudience === "GROUP" ||
    Boolean(effectiveGroupId);
  const agreementRequiresEmail = effectiveEnableAgreement;
  const resolvedEmailProtection = resolveEmailProtection(
    input,
    {
      emailProtected: existingLink.emailProtected,
      emailAuthenticated: existingLink.emailAuthenticated,
      enableNotification: existingLink.enableNotification,
    },
    {
      emailProtected:
        forceEmailAccess || agreementRequiresEmail ? true : undefined,
      emailAuthenticated: forceEmailAccess ? true : undefined,
    },
  );
  const forcedEmailProtected =
    resolvedEmailProtection?.emailProtected ?? input.emailProtected;
  const forcedEmailAuthenticated =
    resolvedEmailProtection?.emailAuthenticated ?? input.emailAuthenticated;
  let resolvedBrandKitId: string | null | undefined = undefined;
  if (input.brandKitId !== undefined) {
    const brandKitResolved = await resolveBrandKitIdInTx(
      tx,
      organizationId,
      input.brandKitId,
    );
    if (!brandKitResolved.ok)
      return { ok: false, error: brandKitResolved.error };
    resolvedBrandKitId = brandKitResolved.id;
  }
  const groupChanged =
    input.groupId !== undefined &&
    (input.groupId || null) !== existingLink.groupId;
  const roomChanged =
    input.dataRoomId !== undefined &&
    (input.dataRoomId || null) !== (existingLink.dataRoomId ?? null);
  // Audience/group coupling (mirrors create): a group always means GROUP
  // audience; GROUP without a group would brick the link.
  const effectiveAudienceType = effectiveGroupId
    ? "GROUP"
    : (input.audienceType ?? existingLink.audienceType);
  if (effectiveAudienceType === "GROUP" && !effectiveGroupId) {
    throw new ApiError({
      code: "bad_request",
      message: "groupId is required for GROUP links",
    });
  }
  if (groupChanged || roomChanged) {
    const effectiveRoomId =
      input.dataRoomId !== undefined
        ? input.dataRoomId
        : (existingLink.dataRoomId ?? null);
    if (effectiveGroupId) {
      const groupCheck = await assertGroupRoomCompatible(
        tx,
        organizationId,
        effectiveGroupId,
        effectiveRoomId,
      );
      if (!groupCheck.ok) return { ok: false, error: groupCheck.error };
    }
  }
  await assertWatermarkConfigWrite(
    tx,
    organizationId,
    input.enableWatermark,
    input.watermarkConfigId,
  );
  // Viewers read a 30s cache keyed by lookup; drop the pre-edit entries.
  await revalidateLinks(tx, [linkId]);
  const [link] = await tx
    .update(Link)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined
        ? { description: normalizeLinkDescription(input.description) }
        : {}),
      ...(shouldWriteKey ? { key: linkKey } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.isArchived !== undefined
        ? { isArchived: input.isArchived }
        : {}),
      ...(forcedEmailProtected !== undefined
        ? { emailProtected: forcedEmailProtected }
        : {}),
      ...(forcedEmailAuthenticated !== undefined
        ? { emailAuthenticated: forcedEmailAuthenticated }
        : {}),
      // Collect links never allow downloads (mirrors create); a PATCH must
      // not turn a file request into a downloadable one.
      ...(isFileRequest
        ? { allowDownload: false }
        : forcedAllowDownload !== undefined || input.allowDownload !== undefined
          ? {
              allowDownload: forcedAllowDownload ?? input.allowDownload,
            }
          : {}),
      ...(resolvedEmailProtection
        ? { enableNotification: resolvedEmailProtection.enableNotification }
        : {}),
      ...(input.password !== undefined
        ? { password: input.password ?? "" }
        : {}),
      ...(input.enableScreenshotProtection !== undefined
        ? { enableScreenshotProtection: input.enableScreenshotProtection }
        : {}),
      ...(input.enableScreenFencing !== undefined
        ? {
            enableScreenFencing: isFileRequest
              ? false
              : input.enableScreenFencing,
          }
        : {}),
      ...(input.enableSearch !== undefined
        ? { enableSearch: input.enableSearch }
        : {}),
      ...(input.enableEmbed !== undefined
        ? { enableEmbed: input.enableEmbed }
        : {}),
      ...(input.expiresAt !== undefined &&
      (!existingLink.expiresAt ||
        input.expiresAt === null ||
        new Date(input.expiresAt).getTime() !==
          existingLink.expiresAt.getTime())
        ? { expiresAt: parseLinkExpiry(input.expiresAt) }
        : {}),
      ...(nextAllowList !== undefined ? { allowList: nextAllowList } : {}),
      ...(nextDenyList !== undefined ? { denyList: nextDenyList } : {}),
      ...(nextEnableAllowList !== undefined
        ? { enableAllowList: nextEnableAllowList }
        : {}),
      ...(nextEnableDenyList !== undefined
        ? { enableDenyList: nextEnableDenyList }
        : {}),
      ...(input.enableCustomMetaTag !== undefined ||
      input.metaTitle !== undefined ||
      input.metaDescription !== undefined ||
      input.metaImage !== undefined ||
      input.metaFavicon !== undefined
        ? {
            // Companion fields imply intent: omitted flag derives enabled
            // instead of silently dropping the meta values.
            enableCustomMetaTag: input.enableCustomMetaTag ?? true,
            // Enabling without replacement fields keeps the stored meta
            // (omitted must not materialize as a wipe); disabling clears.
            ...buildMetaTagFields(
              input.enableCustomMetaTag ?? true,
              input.metaTitle ?? existingLink.metaTitle ?? undefined,
              input.metaDescription ??
                existingLink.metaDescription ??
                undefined,
              input.metaImage ?? existingLink.metaImage ?? undefined,
              input.metaFavicon ?? existingLink.metaFavicon ?? undefined,
              true,
            ),
          }
        : {}),
      ...(input.enableAgreement !== undefined ||
      input.agreementId !== undefined ||
      (agreementPlanLocked && existingLink.enableAgreement)
        ? {
            enableAgreement: effectiveEnableAgreement,
            agreementDocumentId: finalAgreementDocumentId,
          }
        : {}),
      ...(input.enableWatermark !== undefined ||
      input.watermarkConfigId !== undefined ||
      input.watermarkConfigJson !== undefined
        ? (() => {
            // Companion fields imply intent; omitted flag derives enabled.
            const effectiveEnableWatermark = input.enableWatermark ?? true;
            if (!effectiveEnableWatermark) {
              return {
                enableWatermark: false,
                watermarkConfigId: null,
                watermarkConfigJson: undefined,
              };
            }
            const resolvedConfigId =
              input.watermarkConfigId !== undefined
                ? input.watermarkConfigId
                : (existingLink.watermarkConfigId ?? null);
            const resolvedJson = resolvedConfigId
              ? null
              : (input.watermarkConfigJson ??
                existingLink.watermarkConfigJson ??
                null);
            if (!resolvedConfigId && !resolvedJson) {
              throw new ApiError({
                code: "bad_request",
                message:
                  "Watermark requires text, an image, or a saved watermark config",
              });
            }
            return {
              enableWatermark: true,
              watermarkConfigId: resolvedConfigId,
              watermarkConfigJson: resolvedJson,
            };
          })()
        : {}),
      // Forced plan strips (any save), mirroring agreement/domain above.
      ...(securePlanLocked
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
      ...(notifyPlanLocked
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
      ...(emailAuthenticatedPlanLocked ? { emailAuthenticated: false } : {}),
      ...(fencingPlanLocked ? { enableScreenFencing: false } : {}),
      ...(indexFilePlanLocked ? { enableIndexFile: false } : {}),
      ...(searchPlanLocked ? { enableSearch: false } : {}),
      ...(input.audienceType !== undefined || input.groupId !== undefined
        ? {
            audienceType: effectiveAudienceType,
            groupId: effectiveGroupId,
          }
        : {}),
      ...(domainChanged ? { domainId: effectiveDomainId } : {}),
      ...(input.pauseWhenMuted !== undefined
        ? { pauseWhenMuted: input.pauseWhenMuted }
        : {}),
      ...(input.disablePlaybackSpeedChange !== undefined
        ? { disablePlaybackSpeedChange: input.disablePlaybackSpeedChange }
        : {}),
      ...(input.disableFastForward !== undefined
        ? { disableFastForward: input.disableFastForward }
        : {}),
      ...(resolvedBrandKitId !== undefined
        ? { brandKitId: resolvedBrandKitId }
        : {}),
      ...(input.enableIndexFile !== undefined
        ? { enableIndexFile: input.enableIndexFile }
        : {}),
      ...(input.linkType === undefined &&
      derivedPersonalLinkType !== undefined &&
      derivedPersonalLinkType !== existingLink.linkType
        ? { linkType: derivedPersonalLinkType }
        : {}),
      ...(input.dataRoomId !== undefined &&
      effectiveLinkType === "DATAROOM_LINK" &&
      !isFileRequest
        ? { dataRoomId: input.dataRoomId }
        : {}),
      ...(input.linkType !== undefined &&
      input.linkType !== existingLink.linkType
        ? {
            linkType: input.linkType,
            ...(input.linkType === "FILE_REQUEST_LINK"
              ? {
                  documentId: null,
                  viewerUploadEnabled: false,
                  dataroomNewContentPermissionPolicy: null,
                }
              : {
                  fileRequestNodeId: null,
                  viewerFolderUploadEnabled: false,
                  viewerManagePermissions: [],
                  ...(input.linkType !== "DATAROOM_LINK"
                    ? {
                        dataRoomId: null,
                        fileRequestDataRoomNodeId: null,
                        viewerUploadEnabled: false,
                        dataroomNewContentPermissionPolicy: null,
                      }
                    : {}),
                }),
          }
        : {}),
      ...(isFileRequest && collectDest
        ? {
            documentId: null,
            dataRoomId: collectDest.dataRoomId,
            fileRequestNodeId: collectDest.nodeId,
            fileRequestDataRoomNodeId: collectDest.roomNodeId,
            viewerUploadEnabled: false,
            dataroomNewContentPermissionPolicy: null,
            ...(input.viewerFolderUploadEnabled !== undefined
              ? { viewerFolderUploadEnabled: input.viewerFolderUploadEnabled }
              : {}),
            ...(input.viewerManagePermissions !== undefined
              ? {
                  viewerManagePermissions: manageInput ?? [],
                }
              : {}),
          }
        : {}),
      ...(effectiveLinkType === "DATAROOM_LINK" && !isFileRequest
        ? {
            ...(uploadToggleTouched
              ? { viewerUploadEnabled: effectiveViewerUploadToggle }
              : {}),
            ...(uploadToggleTouched
              ? {
                  fileRequestNodeId: null,
                  fileRequestDataRoomNodeId: effectiveViewerUploadToggle
                    ? input.viewerUploadRoomFolderId !== undefined
                      ? // Explicit null/root clears back to the room root.
                        dataroomUploadFolder
                      : existingLink.fileRequestDataRoomNodeId
                    : null,
                  viewerFolderUploadEnabled: effectiveViewerUploadToggle
                    ? (input.viewerFolderUploadEnabled ??
                      existingLink.viewerFolderUploadEnabled)
                    : false,
                  viewerManagePermissions: effectiveViewerUploadToggle
                    ? (manageInput ?? existingLink.viewerManagePermissions)
                    : [],
                }
              : {
                  ...(input.viewerUploadRoomFolderId !== undefined ||
                  input.viewerFolderUploadEnabled !== undefined ||
                  input.viewerManagePermissions !== undefined
                    ? {
                        ...(input.viewerUploadRoomFolderId !== undefined
                          ? {
                              fileRequestDataRoomNodeId: canCollect
                                ? (dataroomUploadFolder ?? null)
                                : null,
                            }
                          : {}),
                        ...(input.viewerFolderUploadEnabled !== undefined
                          ? {
                              viewerFolderUploadEnabled: canCollect
                                ? input.viewerFolderUploadEnabled
                                : false,
                            }
                          : {}),
                        ...(input.viewerManagePermissions !== undefined
                          ? {
                              viewerManagePermissions: manageInput ?? [],
                            }
                          : {}),
                      }
                    : {}),
                }),
          }
        : {}),
      // Set explicitly ("inherit" arrives as null), or the link just became a
      // room link: store the resolved policy (see resolveLinkNewContentPolicy).
      ...(effectiveLinkType === "DATAROOM_LINK" &&
      (input.dataRoomId || existingLink.dataRoomId) &&
      (typeof input.dataroomNewContentPermissionPolicy !== "undefined" ||
        existingLink.linkType !== "DATAROOM_LINK")
        ? {
            dataroomNewContentPermissionPolicy:
              await resolveLinkNewContentPolicy(
                tx,
                context.userId,
                input.dataroomNewContentPermissionPolicy,
              ),
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(andAll(eq(Link.id, linkId), eq(Link.organizationId, organizationId)))
    .returning();
  if (!link) {
    return { ok: false, error: { code: "failed" } };
  }
  if (link.isArchived || !link.isActive) {
    const children = await tx
      .update(Link)
      .set({
        isActive: false,
        ...(link.isArchived ? { isArchived: true } : {}),
        updatedAt: new Date(),
      })
      .where(eq(Link.parentLinkId, link.id))
      .returning({ id: Link.id });
    if (children.length > 0) {
      await revalidateLinks(
        tx,
        children.map((child) => child.id),
      );
    }
  }
  // The key may have changed: drop the new lookup too (the old one went above).
  await revalidateLinks(tx, [link.id]);
  if (
    link.linkType === "DATAROOM_LINK" &&
    link.dataRoomId &&
    (link.dataRoomId !== existingLink.dataRoomId ||
      existingLink.linkType !== "DATAROOM_LINK")
  ) {
    const { seedPendingHidesForLink } =
      await import("@/features/sharing/server");
    await seedPendingHidesForLink(tx, {
      linkId: link.id,
      dataRoomId: link.dataRoomId,
    });
  }
  // Net counter delta in one pass: a doc counts this link only while not archived, so archive toggles
  // and agreement swaps (even together) settle without double-counting.
  {
    const deltas = new Map<string, number>();
    const addCount = (
      target: Map<string, number>,
      docId: string | null,
      archived: boolean,
    ) => {
      if (docId && !archived) {
        target.set(docId, (target.get(docId) ?? 0) + 1);
      }
    };
    const before = new Map<string, number>();
    const after = new Map<string, number>();
    addCount(before, existingLink.documentId, existingLink.isArchived);
    if (existingLink.agreementDocumentId !== existingLink.documentId) {
      addCount(
        before,
        existingLink.agreementDocumentId,
        existingLink.isArchived,
      );
    }
    addCount(after, link.documentId, link.isArchived);
    if (link.agreementDocumentId !== link.documentId) {
      addCount(after, link.agreementDocumentId, link.isArchived);
    }
    for (const [docId, count] of after) {
      deltas.set(docId, (deltas.get(docId) ?? 0) + count);
    }
    for (const [docId, count] of before) {
      deltas.set(docId, (deltas.get(docId) ?? 0) - count);
    }
    for (const [docId, delta] of deltas) {
      if (delta === 0) deltas.delete(docId);
    }
    if (deltas.size > 0) {
      await bumpDocumentLinkCounts(tx, deltas, organizationId);
    }
  }
  if (
    !isFileRequest &&
    effectiveLinkType === "DATAROOM_LINK" &&
    (input.boardSectionIds !== undefined || roomChanged)
  ) {
    const roomId = link.dataRoomId ?? existingLink.dataRoomId;
    if (!roomId) {
      // Throw so the transaction rolls back the link write too.
      throw new ApiError({
        code: "bad_request",
        message: "Dataroom required to attach task sections.",
      });
    }
    const { setLinkSections } = await import("@/features/datarooms/server");
    const attached = await setLinkSections({
      linkId,
      dataRoomId: roomId,
      sectionIds: input.boardSectionIds,
      tx,
    });
    if (!attached.ok) {
      // Throw so the transaction rolls back the link write too.
      throw new ApiError({
        code: "bad_request",
        message: attached.message,
      });
    }
  }
  if (input.tagIds !== undefined) {
    if (input.tagIds.length > MAX_TAGS_PER_ENTITY) {
      throw new ApiError({
        code: "bad_request",
        message: "Too many tags",
      });
    }
    await tx.delete(LinkTag).where(eq(LinkTag.linkId, linkId));
    if (input.tagIds.length > 0) {
      // Every linked tag must belong to the active org — binding a foreign Tag
      // id would attach another tenant's taxonomy to this link.
      await assertTagsInOrgTx(tx, organizationId, input.tagIds);
      await tx.insert(LinkTag).values(
        [...new Set(input.tagIds)].map((tagId) => ({
          linkId,
          tagId,
        })),
      );
    }
  }
  // Companion fields imply intent: customFields without the flag replace
  // rows instead of silently no-oping.
  if (
    input.customFieldsEnabled !== undefined ||
    input.customFields !== undefined
  ) {
    const effectiveCustomFieldsEnabled = input.customFieldsEnabled ?? true;
    await tx.delete(CustomField).where(eq(CustomField.linkId, linkId));
    if (effectiveCustomFieldsEnabled && input.customFields?.length) {
      await tx
        .insert(CustomField)
        .values(buildCustomFields(input.customFields, linkId));
    }
  }
  const updatedFields = diffUpdatedLinkFields(existingLink, link, input);
  const action = deriveUpdateAction(
    { isArchived: input.isArchived, isActive: input.isActive },
    { isArchived: existingLink.isArchived, isActive: existingLink.isActive },
  );
  const dispatch =
    updatedFields.length === 0
      ? null
      : await buildLinkDispatch({
          tx,
          organizationId,
          action,
          link,
          userId: context.userId,
          updatedFields,
        });
  if (action === "deactivated" || action === "archived") {
    // Disjoint from the linkManageLifecycle shells/revokeAccess: covers the service/v1/edit-form path;
    // overlap is absorbed by the emitter's per-action/day dedupe. Deferred past commit (caller's tx).
    afterCommit(() =>
      waitUntil(
        emit("link:disabled", () =>
          notifyLinkDisabled({
            organizationId,
            linkId,
            action,
            actorUserId: context.userId,
          }),
        ),
      ),
    );
  }
  return {
    ok: true,
    data: {
      link,
      dispatch,
      updatedFields: updatedFields.length > 0 ? updatedFields : undefined,
      policyChanged: policyHash(existingLink) !== policyHash(link),
    },
  };
}
