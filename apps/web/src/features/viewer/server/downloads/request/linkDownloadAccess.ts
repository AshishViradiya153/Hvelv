import "server-only";

import type { NextRequest } from "next/server";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server";
import { guardViewerLink } from "@/features/datarooms/server";
import { extractViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { isViewSessionFresh } from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import { ApiError } from "@/lib/api/errors";

import { assertViewerDownloadAsset } from "./viewerDownloadAsset";

type DownloadLink = {
  isActive: boolean;
  isArchived: boolean;
  expiresAt: Date | null;
  domainId: string | null;
  domain: { archived: boolean; verified: boolean } | null;
  audienceType: string | null | undefined;
  groupId: string | null | undefined;
  organizationId: string | null;
  enableAgreement?: boolean | null | undefined;
  agreementDocumentId?: string | null | undefined;
  documentId?: string | null | undefined;
};

const forbidden = (message: string) =>
  new ApiError({ code: "forbidden", message });

/** Downgrade residue: agreement-gated downloads fail closed without the plan feature. */
export async function assertAgreementPlanAllowed(
  link: {
    enableAgreement?: boolean | null | undefined;
    agreementDocumentId?: string | null | undefined;
  },
  organizationId: string | null | undefined,
): Promise<void> {
  if (!link.enableAgreement || !link.agreementDocumentId) return;
  if (organizationId && (await featureAllowed(organizationId, "oneClickNda"))) {
    return;
  }
  throw new ApiError({ code: "not_found", message: "Link not found" });
}

/** One download boundary: link/domain/room/view/asset checks shared by bulk and folder paths. */
export async function assertLinkDownloadAccess(input: {
  request: NextRequest;
  linkId: string;
  viewId: string;
  assetToken?: string | null | undefined;
  cookieAssetToken?: string | null | undefined;
  view: { viewedAt: Date | null };
  link: DownloadLink;
  organizationId: string;
  roomArchived: boolean;
}): Promise<void> {
  const { link, view } = input;

  // The same availability rule as viewing; the room is checked below from
  // the caller's own room row.
  guardViewerLink({
    ...link,
    domain: link.domain,
    dataRoomId: null,
    dataRoom: null,
  });
  await assertLinkGroupAvailable(link);
  await assertAgreementPlanAllowed(link, input.organizationId);
  if (input.link.audienceType === "GROUP") {
    const viewRow = await db.query.View.findFirst({
      columns: { viewerId: true },
      where: { id: input.viewId, linkId: input.linkId },
    });
    const stillAllowed = await groupAccessStillValid({
      audienceType: input.link.audienceType,
      groupId: input.link.groupId,
      viewerId: viewRow?.viewerId ?? null,
      organizationId: input.organizationId,
    });
    if (!stillAllowed) {
      throw forbidden("You don't have permission to access this content.");
    }
  }

  if (input.roomArchived) {
    throw new ApiError({
      code: "not_found",
      message: "Link is no longer available.",
    });
  }

  if (!isViewSessionFresh(view.viewedAt)) {
    throw forbidden("View session has expired");
  }

  const cookieAssetToken =
    input.cookieAssetToken ??
    extractViewAssetToken(input.request, input.linkId);
  const assetToken = input.assetToken ?? cookieAssetToken ?? undefined;
  if (!assetToken) {
    throw new ApiError({
      code: "unauthorized",
      message: "assetToken is required",
    });
  }

  await assertViewerDownloadAsset({
    linkId: input.linkId,
    organizationId: input.organizationId,
    viewId: input.viewId,
    assetToken,
    fallbackAssetToken: cookieAssetToken,
  });
}
