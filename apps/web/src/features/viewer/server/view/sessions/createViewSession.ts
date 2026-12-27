import "server-only";

import { db, eq } from "@hvelv/db";
import { View } from "@hvelv/db/schema";

import {
  grantRoomVisit,
  verificationLedger,
} from "@/features/analytics/server";
import { bumpDocumentViewCount } from "@/features/documents/server";
import { createViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import {
  mintAnalyticsProof,
  type AnalyticsProofPayload,
} from "@/features/viewer/server/utils/tracking/analyticsProof";
import { bumpViewCounts } from "@/features/viewer/server/view/analytics/visitCounters";
import {
  buildIdentityAttachPatch,
  missingAgreementViewerName,
  normalizeViewerEmail,
  openViewNeedsIdentityAttach,
  viewRequiresViewerName,
} from "@/features/viewer/server/view/auth/tokens/viewIdentity";
import { ApiError } from "@/lib/api/errors";
import { isEffectiveDownloadOnly } from "@/lib/constants/fileTypes";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

export { normalizeViewerEmail } from "@/features/viewer/server/view/auth/tokens/viewIdentity";

interface ViewSession {
  viewId: string;
  viewerId: string | null;
  assetToken: string;
  analyticsProof: string;
  isNewView: boolean;
  isDownloadOnly: boolean;
}

export type ResumedView = {
  id: string;
  viewerId: string | null;
  viewerEmail: string | null;
  viewerName: string | null;
};

export async function resumeViewFromProof(params: {
  linkId: string;
  documentId?: string | null | undefined;
  dataroomId?: string | null | undefined;
  groupId?: string | null | undefined;
  proof: AnalyticsProofPayload | null;
  /** Current link policy hash; a proof minted under another policy never resumes. */
  expectedPolicyHash: string;
}): Promise<ResumedView | null> {
  const { linkId, documentId, dataroomId, groupId, proof } = params;
  if (!proof || proof.linkId !== linkId) return null;
  if (
    !proof.policyHash ||
    !secureEqual(proof.policyHash, params.expectedPolicyHash)
  ) {
    return null;
  }

  if ((proof.documentId ?? null) !== (documentId ?? null)) return null;
  const scopeMatches = (
    proofValue: string | undefined,
    requested: string | null | undefined,
  ) => requested === undefined || (proofValue ?? null) === requested;
  if (!scopeMatches(proof.dataroomId, dataroomId)) return null;
  if (!scopeMatches(proof.groupId, groupId)) return null;

  const reused = await db.query.View.findFirst({
    columns: {
      id: true,
      viewerId: true,
      viewerEmail: true,
      viewerName: true,
    },
    where: {
      id: proof.viewId,
      linkId,
      isArchived: false,
      ...(proof.organizationId ? { organizationId: proof.organizationId } : {}),
    },
  });

  return reused
    ? {
        id: reused.id,
        viewerId: reused.viewerId ?? null,
        viewerEmail: reused.viewerEmail ?? null,
        viewerName: reused.viewerName ?? null,
      }
    : null;
}

interface DocumentDownloadFields {
  downloadOnly: boolean | null;
  type: string | null;
  fileSize: number | null;
  versions: Array<{ contentType: string | null }>;
}

export function documentIsDownloadOnly(
  document: DocumentDownloadFields | null | undefined,
): boolean {
  if (!document) return false;
  return isEffectiveDownloadOnly({
    downloadOnly: document.downloadOnly,
    type: document.type,
    contentType: document.versions[0]?.contentType ?? null,
    fileSize: document.fileSize,
  });
}

export type ViewIdentityFields = {
  viewerEmail?: string | null | undefined;
  viewerName?: string | null | undefined;
  viewerId?: string | null | undefined;
  verified?: boolean | undefined;
};

export function assertAgreementViewerName(params: {
  isAgreementDocument?: boolean | null | undefined;
  enableAgreement?: boolean | null | undefined;
  viewerName?: string | null | undefined;
}): void {
  if (!viewRequiresViewerName(params)) return;
  if (!missingAgreementViewerName(params.viewerName)) return;
  throw new ApiError({
    code: "bad_request",
    message: "Name is required to continue.",
  });
}

function normalizeIdentity(
  identity: ViewIdentityFields | undefined,
): ViewIdentityFields | undefined {
  if (!identity) return undefined;
  return {
    ...identity,
    viewerEmail: normalizeViewerEmail(identity.viewerEmail),
    viewerName: identity.viewerName?.trim() || null,
  };
}

/** Sync: asset auth needs the View row before page fetches. */
async function insertDocumentView(params: {
  linkId: string;
  organizationId: string;
  documentId: string | null;
  isDownloadOnly: boolean;
  identity?: ViewIdentityFields | undefined;
  isAgreementDocument?: boolean | null | undefined;
  enableAgreement?: boolean | null | undefined;
}): Promise<string> {
  const identity = normalizeIdentity(params.identity);
  assertAgreementViewerName({
    isAgreementDocument: params.isAgreementDocument,
    enableAgreement: params.enableAgreement,
    viewerName: identity?.viewerName,
  });

  const { linkId, organizationId, documentId, isDownloadOnly } = params;

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(View)
      .values({
        linkId,
        viewerEmail: identity?.viewerEmail ?? null,
        viewerName: identity?.viewerName ?? null,
        documentId: documentId ?? undefined,
        organizationId,
        viewerId: identity?.viewerId ?? undefined,
        verified: identity?.verified ?? false,
        viewType: "DOCUMENT_VIEW",
        isDownloadOnly,
        // Not a room visit, so there is no room to be verified in.
        verificationSyncedAt: verificationLedger({
          dataroomId: null,
          verified: identity?.verified ?? false,
        }),
      })
      .returning({ id: View.id });

    if (!created) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to create view",
      });
    }

    await bumpViewCounts(tx, {
      linkId,
      viewType: "DOCUMENT_VIEW",
      documentId,
      viewerId: identity?.viewerId ?? undefined,
    });
    await bumpDocumentViewCount(tx, documentId ?? undefined, organizationId);

    return created.id;
  });
}

/** Partial and idempotent: fills only missing identity fields. */
export async function attachIdentityToOpenView(params: {
  viewId: string;
  identity: ViewIdentityFields;
}): Promise<ResumedView> {
  const result = await db.transaction(async (tx) => {
    // Row-lock the view so concurrent attaches serialize their
    // read-compute-patch cycle instead of last-writer-winning.
    const locked = await tx
      .select({
        id: View.id,
        viewerId: View.viewerId,
        viewerEmail: View.viewerEmail,
        viewerName: View.viewerName,
        organizationId: View.organizationId,
        dataRoomId: View.dataRoomId,
        viewedAt: View.viewedAt,
      })
      .from(View)
      .where(eq(View.id, params.viewId))
      .for("update")
      .limit(1);
    const current = locked[0];

    if (!current) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to attach view identity",
      });
    }

    const resumed: ResumedView = {
      id: current.id,
      viewerId: current.viewerId ?? null,
      viewerEmail: current.viewerEmail ?? null,
      viewerName: current.viewerName ?? null,
    };

    const patch = buildIdentityAttachPatch(resumed, params.identity);
    if (!patch) return { resumed, provenRoomVisit: null };

    const [updated] = await tx
      .update(View)
      .set(patch)
      .where(eq(View.id, params.viewId))
      .returning({
        id: View.id,
        viewerId: View.viewerId,
        viewerEmail: View.viewerEmail,
        viewerName: View.viewerName,
        organizationId: View.organizationId,
        dataRoomId: View.dataRoomId,
        viewedAt: View.viewedAt,
      });

    if (!updated) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to attach view identity",
      });
    }

    return {
      resumed: {
        id: updated.id,
        viewerId: updated.viewerId ?? null,
        viewerEmail: updated.viewerEmail ?? null,
        viewerName: updated.viewerName ?? null,
      },
      // The visit is proven now: it owes a grant it did not owe a moment ago.
      provenRoomVisit:
        patch.verified === true
          ? {
              id: updated.id,
              organizationId: updated.organizationId,
              dataRoomId: updated.dataRoomId,
              viewedAt: updated.viewedAt,
            }
          : null,
    };
  });

  // After the transaction: the grant marks the visit in the ledger, and the
  // row is locked until the transaction ends.
  if (result.provenRoomVisit) {
    grantRoomVisit({ ...result.provenRoomVisit, verified: true });
  }
  return result.resumed;
}

interface OpenDocViewSessionOptions {
  linkId: string;
  organizationId: string;
  documentId: string | null;
  document: DocumentDownloadFields | null | undefined;
  proof: AnalyticsProofPayload | null;
  versionNumber?: number | undefined;
  documentVersionId?: string | null | undefined;
  identity?: ViewIdentityFields | undefined;
  isAgreementDocument?: boolean | null | undefined;
  enableAgreement?: boolean | null | undefined;
  dataroomId?: string | null | undefined;
  groupId?: string | null | undefined;
  resumed?: ResumedView | null | undefined;
  policyHash: string;
}

export async function createDocViewSession(
  params: OpenDocViewSessionOptions,
): Promise<ViewSession> {
  const {
    linkId,
    organizationId,
    documentId,
    document,
    proof,
    versionNumber,
    documentVersionId,
    identity,
    isAgreementDocument,
    enableAgreement,
    dataroomId,
    groupId,
    policyHash: tokenPolicyHash,
  } = params;

  const isDownloadOnly = documentIsDownloadOnly(document);
  const resumed =
    params.resumed !== undefined
      ? params.resumed
      : await resumeViewFromProof({
          linkId,
          documentId,
          dataroomId,
          groupId,
          proof,
          expectedPolicyHash: tokenPolicyHash,
        });

  let viewId = resumed?.id;
  let viewerId = resumed?.viewerId ?? null;
  let isNewView = !resumed;

  if (resumed) {
    assertAgreementViewerName({
      isAgreementDocument,
      enableAgreement,
      viewerName: identity?.viewerName?.trim() || resumed.viewerName,
    });
  }

  if (
    resumed &&
    identity &&
    openViewNeedsIdentityAttach(resumed, {
      email: identity.viewerEmail,
      name: identity.viewerName,
    })
  ) {
    const attached = await attachIdentityToOpenView({
      viewId: resumed.id,
      identity,
    });
    viewerId = attached.viewerId;
  }

  if (!viewId) {
    viewId = await insertDocumentView({
      linkId,
      organizationId,
      documentId,
      isDownloadOnly,
      identity,
      isAgreementDocument,
      enableAgreement,
    });
    viewerId = normalizeIdentity(identity)?.viewerId ?? null;
    isNewView = true;
  }

  return {
    viewId,
    viewerId,
    isNewView,
    isDownloadOnly,
    assetToken: createViewAssetToken({
      linkId,
      viewId,
      documentId,
      versionId: documentVersionId,
      policyHash: tokenPolicyHash,
    }),
    analyticsProof: mintAnalyticsProof({
      linkId,
      viewId,
      viewerId,
      documentId,
      dataroomId,
      groupId,
      organizationId,
      versionNumber,
      policyHash: tokenPolicyHash,
    }),
  };
}
