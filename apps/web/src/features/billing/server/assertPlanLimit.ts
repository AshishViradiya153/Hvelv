import "server-only";

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { waitUntil } from "@vercel/functions";

import {
  and,
  db,
  eq,
  inArray,
  runDetachedFromAfterCommit,
  type DbOrTx,
} from "@hvelv/db";
import {
  dataRoom,
  DocumentVersion,
  LinkPreset,
  node,
  Tag,
} from "@hvelv/db/schema";

import type { EntitlementKey } from "@/features/billing/shared/entitlements.ts";
import {
  dataroomWritesAllowed,
  documentUploadScope,
  type DocumentScope,
  type PlanFeature,
} from "@/features/billing/shared/plans/planUi.ts";
import {
  canUploadFolders,
  documentLimitMessage,
  documentPlanRequiredMessage,
  maxUploadBytes,
  planLimits,
  versionsPerFileLimit,
  type PlanResource,
} from "@/features/billing/shared/plans/resourceLimits.ts";
import { ApiError } from "@/lib/api/errors";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { formatFileSize } from "@/lib/utils/text/format";

import {
  getEntitlements,
  getOrgPlanKey,
  getPrivateS3Access,
  hasEntitlement,
} from "./license";

export { getOrgPlanKey };

export type ServerCapResource = Exclude<PlanResource, "documents">;

function capError(message: string): ApiError {
  return new ApiError({ code: "exceeded_limit", message });
}

export function isCapError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.code === "exceeded_limit";
}

export async function runPlanAssert(
  fn: () => Promise<void>,
): Promise<{ success: false; error: string } | null> {
  try {
    await fn();
    return null;
  } catch (error) {
    if (isCapError(error)) return { success: false, error: error.message };
    throw error;
  }
}

export async function featureAllowed(
  organizationId: string,
  feature: EntitlementKey,
): Promise<boolean> {
  // Add-on entitlements survive base-plan end during grace.
  if (feature === "privateS3") {
    return (await getPrivateS3Access(organizationId)).canWrite;
  }
  if ((await getOrgPlanKey(organizationId)) === null) return false;
  return hasEntitlement(organizationId, feature);
}

/** Server mirror of OrgAccessGate: no usable plan, no org access. */
export async function isOrgAccessDenied(
  organizationId: string,
): Promise<boolean> {
  return (await getOrgPlanKey(organizationId)) === null;
}

export async function assertOrgAccessAllowed(
  organizationId: string,
): Promise<void> {
  if (!(await isOrgAccessDenied(organizationId))) return;
  throw new ApiError({
    code: "exceeded_limit",
    message: "Organization access is denied until billing is resolved.",
  });
}

/** Mirrors the dashboard gate so the server never persists a feature the UI hides. */
export async function lockedPlanFeatures(
  organizationId: string,
): Promise<(feature: PlanFeature) => boolean> {
  if ((await getOrgPlanKey(organizationId)) === null) return () => true;
  const entitlements = await getEntitlements(organizationId);
  return (feature) => !entitlements[feature];
}

/** Refuse a plan-gated write with the reason the dashboard would have shown. */
export async function assertFeatureAllowed(
  organizationId: string,
  feature: EntitlementKey,
  message: string,
): Promise<void> {
  if (await featureAllowed(organizationId, feature)) return;
  throw new ApiError({ code: "exceeded_limit", message });
}

export async function assertPersonalSpace(
  organizationId: string,
): Promise<void> {
  await assertFeatureAllowed(
    organizationId,
    "personalSpace",
    "Personal space requires the Business+ plan. Upgrade to use private per-member workspaces.",
  );
}

/** Shared counter so client gates display the same pool the cap charges. */
export async function countPlanResource(
  organizationId: string,
  resource: ServerCapResource,
): Promise<number> {
  return resourceCount(db, organizationId, resource);
}

async function resourceCount(
  client: DbOrTx,
  organizationId: string,
  resource: ServerCapResource,
): Promise<number> {
  switch (resource) {
    case "folders":
      return client.$count(
        node,
        and(
          eq(node.organizationId, organizationId),
          inArray(node.spaceType, ["LIBRARY", "PERSONAL"]),
          eq(node.nodeType, "FOLDER"),
          eq(node.status, "active"),
        ),
      );
    case "tags":
      return client.$count(Tag, eq(Tag.organizationId, organizationId));
    case "linkPresets":
      return client.$count(
        LinkPreset,
        eq(LinkPreset.organizationId, organizationId),
      );
    case "datarooms":
      return client.$count(
        dataRoom,
        and(
          eq(dataRoom.organizationId, organizationId),
          eq(dataRoom.isArchived, false),
        ),
      );
    default: {
      const _exhaustive: never = resource;
      return _exhaustive;
    }
  }
}

const CAP_MESSAGES = {
  folders: (cap: number) =>
    msg`Folder limit reached (${cap}). Upgrade to create more.`,
  tags: (cap: number) =>
    msg`Tag limit reached (${cap}). Upgrade to create more.`,
  linkPresets: (cap: number) =>
    msg`Link preset limit reached (${cap}). Upgrade to create more.`,
  datarooms: (cap: number) =>
    msg`Dataroom limit reached (${cap}). Upgrade to create more.`,
} as const satisfies Record<
  ServerCapResource,
  (cap: number) => MessageDescriptor
>;

/** A plan-less org has no ceiling; "limit reached (0)" is meaningless. */
const CAP_NO_PLAN_MESSAGES = {
  folders: msg`Creating folders requires an active plan or trial. Start a trial to create folders.`,
  tags: msg`Creating tags requires an active plan or trial. Start a trial to create tags.`,
  linkPresets: msg`Creating link presets requires an active plan or trial. Start a trial to create link presets.`,
  datarooms: msg`Creating datarooms requires an active plan or trial. Start a trial to create datarooms.`,
} as const satisfies Record<ServerCapResource, MessageDescriptor>;

/** Pre-flight fails fast, but creates must still claim the cap inside the insert transaction. */
export async function assertCap(
  organizationId: string,
  resource: ServerCapResource,
  delta = 1,
): Promise<void> {
  await assertCapOn(db, organizationId, resource, delta);
}

async function assertCapOn(
  client: DbOrTx,
  organizationId: string,
  resource: ServerCapResource,
  delta: number,
): Promise<void> {
  if (delta <= 0) return;

  const translate = await serverMsgTranslator();
  const planKey = await getOrgPlanKey(organizationId);
  if (planKey == null) {
    throw capError(translate(CAP_NO_PLAN_MESSAGES[resource]));
  }

  const cap = planLimits(planKey)[resource];
  if (cap == null) return;

  const count = await resourceCount(client, organizationId, resource);
  if (count + delta > cap) {
    throw capError(translate(CAP_MESSAGES[resource](cap)));
  }
}

function capLockKey(
  organizationId: string,
  resource: ServerCapResource,
): string {
  return `cap:${resource}:${organizationId}`;
}

/** Advisory lock for an arbitrary key; held to the end of the transaction. */
async function lockNamed(tx: DbOrTx, key: string): Promise<void> {
  await advisoryXactLock(tx, key);
}

/** Serialize cap claims per (org, resource) before the insert tx or recount sees a pre-commit snapshot. */
export async function lockCap(
  tx: DbOrTx,
  organizationId: string,
  resource: ServerCapResource,
): Promise<void> {
  await lockNamed(tx, capLockKey(organizationId, resource));
}

export async function assertCapTx(
  tx: DbOrTx,
  organizationId: string,
  resource: ServerCapResource,
  delta = 1,
): Promise<void> {
  await assertCapOn(tx, organizationId, resource, delta);
}

/** Serialize cap claims for the org, then assert the cap; call inside the insert transaction. */
export async function claimCapTx(
  tx: DbOrTx,
  organizationId: string,
  resource: ServerCapResource,
  delta = 1,
): Promise<void> {
  await lockCap(tx, organizationId, resource);
  await assertCapTx(tx, organizationId, resource, delta);
}

/** Active placements in the scope the document cap charges on ("org": LIBRARY/PERSONAL, "dataroom": DATAROOM). */
export async function countDocumentPlacements(
  client: DbOrTx,
  organizationId: string,
  scope: DocumentScope,
): Promise<number> {
  return scope.kind === "org"
    ? client.$count(
        node,
        and(
          eq(node.organizationId, organizationId),
          inArray(node.spaceType, ["LIBRARY", "PERSONAL"]),
          eq(node.nodeType, "DOCUMENT"),
          eq(node.status, "active"),
        ),
      )
    : client.$count(
        node,
        and(
          eq(node.organizationId, organizationId),
          eq(node.dataRoomId, scope.dataRoomId),
          eq(node.spaceType, "DATAROOM"),
          eq(node.nodeType, "DOCUMENT"),
          eq(node.status, "active"),
        ),
      );
}

/** Pre-flight and insert charge the same rule, so they cannot disagree. */
export async function remainingDocumentSlots(args: {
  organizationId: string;
  placements: { dataRoomId: string | null; libraryVisible: boolean };
}): Promise<number> {
  const planKey = await getOrgPlanKey(args.organizationId);
  if (planKey == null) return 0;
  // Downgraded org: dataroom writes are refused below, so report no slots
  // instead of the unmetered placement rule.
  if (args.placements.dataRoomId && !dataroomWritesAllowed(planKey)) return 0;
  const cap = planLimits(planKey).documents;
  if (cap == null) return Number.POSITIVE_INFINITY;
  const scope = documentUploadScope(planKey, args.placements);
  // Null scope is the published unmetered placement rule.
  if (!scope) return Number.POSITIVE_INFINITY;
  const count = await countDocumentPlacements(db, args.organizationId, scope);
  return Math.max(0, cap - count);
}

/** Charge delta docs in the insert tx; business+ meters per dataroom, personal/pro the library pool. */
export async function assertDocumentUploadCap(
  tx: DbOrTx,
  organizationId: string,
  placements: { dataRoomId: string | null; libraryVisible: boolean },
  delta = 1,
): Promise<void> {
  if (delta <= 0) return;

  const translate = await serverMsgTranslator();
  const planKey = await getOrgPlanKey(organizationId);
  if (planKey == null) {
    throw new ApiError({
      code: "exceeded_limit",
      message: documentPlanRequiredMessage(undefined, translate),
    });
  }

  // personal/pro sell zero datarooms: a downgraded org must not keep writing
  // into rooms through the "hidden from library" unmetered placement.
  if (placements.dataRoomId && !dataroomWritesAllowed(planKey)) {
    throw new ApiError({
      code: "exceeded_limit",
      message: translate(
        msg`Uploading to datarooms requires the Business plan or higher. Upgrade to continue.`,
      ),
    });
  }

  const cap = planLimits(planKey).documents;
  if (cap === null) return;

  const scope = documentUploadScope(planKey, placements);
  // Unmetered placement: no lock or count.
  if (!scope) return;

  await lockNamed(
    tx,
    scope.kind === "org"
      ? `cap:documents:${organizationId}`
      : `cap:documents:${organizationId}:room:${scope.dataRoomId}`,
  );

  const count = await countDocumentPlacements(tx, organizationId, scope);
  if (count + delta > cap) {
    waitUntil(
      runDetachedFromAfterCommit(async () => {
        const { emit, notifyDocumentStorageLimit } =
          await import("@/features/notifications/server");
        await emit("document:storage-limit", () =>
          notifyDocumentStorageLimit(organizationId, {
            used: count,
            limit: cap,
            dataRoomId: scope.kind === "dataroom" ? scope.dataRoomId : null,
          }),
        );
      }),
    );
    // Name the pool: the same ceiling means "this dataroom" on business+
    // and "your whole library" on personal/pro.
    throw new ApiError({
      code: "exceeded_limit",
      message: documentLimitMessage(
        cap,
        scope.kind === "dataroom" ? "dataroom" : "library",
        undefined,
        translate,
      ),
    });
  }
}

export async function assertUploadSizeAllowed(
  organizationId: string,
  fileSize: number | null | undefined,
): Promise<void> {
  if (fileSize == null) return;
  const translate = await serverMsgTranslator();
  const planKey = await getOrgPlanKey(organizationId);
  if (planKey == null) {
    throw new ApiError({
      code: "exceeded_limit",
      message: translate(
        msg`Uploading requires an active plan or trial. Start a trial to upload files.`,
      ),
    });
  }
  const max = maxUploadBytes(planKey);
  if (fileSize > max) {
    // The same formatter the upload UI uses: one size format everywhere.
    const maxLabel = formatFileSize(max);
    throw new ApiError({
      code: "exceeded_limit",
      message: translate(
        msg`File size exceeds the plan limit (${maxLabel}). Upgrade to upload larger files.`,
      ),
    });
  }
}

export async function assertVersionCapTx(
  tx: DbOrTx,
  organizationId: string,
  documentId: string,
): Promise<void> {
  const planKey = await getOrgPlanKey(organizationId);
  if (planKey == null) {
    const translate = await serverMsgTranslator();
    throw new ApiError({
      code: "exceeded_limit",
      message: documentPlanRequiredMessage(
        translate(msg`add more versions`),
        translate,
      ),
    });
  }

  const cap = versionsPerFileLimit(planKey);
  if (cap == null) return;

  // Serialize version claims per document: the count and insert are separate.
  await lockNamed(tx, `cap:versions:${documentId}`);
  const count = await tx.$count(
    DocumentVersion,
    eq(DocumentVersion.documentId, documentId),
  );
  if (count + 1 > cap) {
    throw new ApiError({
      code: "exceeded_limit",
      message: (await serverMsgTranslator())(
        msg`Version limit reached (${cap}). Upgrade to add more versions.`,
      ),
    });
  }
}

/** Folder gate + count pre-flight; cap claimed on the exact insert set. */
export async function assertFolderUploadAllowed(
  organizationId: string,
  newFolderCount: number,
): Promise<void> {
  if (newFolderCount <= 0) return;

  const translate = await serverMsgTranslator();
  const planKey = await getOrgPlanKey(organizationId);
  if (planKey == null) {
    throw capError(translate(CAP_NO_PLAN_MESSAGES.folders));
  }

  if (!canUploadFolders(planKey)) {
    throw capError(
      translate(
        msg`Folder upload requires Pro. You can upload multiple files, but not folders, on the Personal plan.`,
      ),
    );
  }

  const cap = planLimits(planKey).folders;
  if (cap == null) return;

  const count = await resourceCount(db, organizationId, "folders");
  if (count + newFolderCount > cap) {
    throw capError(translate(CAP_MESSAGES.folders(cap)));
  }
}
