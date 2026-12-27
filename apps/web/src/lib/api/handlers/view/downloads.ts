import { guardViewerLink } from "@/features/datarooms/server/rooms/archiveGate";
import { resolveLinkDownloads } from "@/features/sharing/server/permissions/linkDownloadPerms";
import {
  accessDecisionError,
  canAccessViewerDownload,
  loadDownloadManifest,
  loadDownloadRow,
  loadDownloadWatermark,
  toDownloadJson,
  type DownloadJsonRow,
  type DownloadRow,
} from "@/features/viewer/server/downloads/request/canAccessDownload";
import { signArchiveDownload } from "@/features/viewer/server/downloads/request/signArchiveDownload";
import { assertViewerDownloadAsset } from "@/features/viewer/server/downloads/request/viewerDownloadAsset";
import { recordZipDownload } from "@/features/viewer/server/downloads/zip/viewerZipAnalytics";
import { extractViewAssetToken } from "@/features/viewer/server/utils/tokens/viewAssetToken";
import { isViewSessionFresh } from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";
import { assertLinkGroupAvailable } from "@/features/viewer/server/view/auth/gate/linkGroupAccess";
import {
  parseDownloadActionId,
  parseEventTime,
} from "@/features/viewer/server/view/schemas/linkDownloadSchema";
import { viewerDownloadIsOwner } from "@/features/viewer/shared/downloads/viewerDownloadOwnership";
import {
  downloadZipWatermarkPolicy,
  zipWatermarkPolicyMismatch,
} from "@/features/viewer/shared/downloads/watermarkPolicy";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";

import { db, desc, eq, inArray, sql } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { ApiError } from "@/lib/api/errors";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { coerceWatermark } from "@/lib/trigger/bulkDownloadZip/helpers";
import { sqlTextList } from "@/lib/utils/sql";
import { getWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";
import { emitWebhook } from "@/lib/webhooks/emit";

async function requireViewerSession(args: {
  request: NextRequest;
  linkId: string;
  viewId: string | null;
}): Promise<{ organizationId: string; viewId: string }> {
  // The query viewId is part of the contract: never silently substitute the
  // token's view, or analytics/audit can be attributed to a different session.
  if (!args.viewId) {
    throw new ApiError({ code: "bad_request", message: "viewId is required" });
  }
  const assetToken = extractViewAssetToken(args.request, args.linkId);
  if (!assetToken) {
    throw new ApiError({
      code: "unauthorized",
      message: "Asset token required",
    });
  }
  const link = await db.query.Link.findFirst({
    columns: {
      id: true,
      organizationId: true,
      isActive: true,
      isArchived: true,
      expiresAt: true,
      domainId: true,
      dataRoomId: true,
      audienceType: true,
      groupId: true,
      documentId: true,
      enableAgreement: true,
      agreementDocumentId: true,
    },
    where: { id: args.linkId },
    with: {
      Domain: { columns: { archived: true, verified: true } },
      dataRoom: { columns: { isArchived: true } },
    },
  });
  if (!link) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  guardViewerLink({
    ...link,
    domain: link.Domain,
    dataRoom: link.dataRoom,
  });
  await assertLinkGroupAvailable(link);
  const organizationId = link.organizationId;
  const agreementAttached = Boolean(
    link.enableAgreement && link.agreementDocumentId,
  );
  if (
    agreementAttached &&
    !(await featureAllowed(organizationId, "oneClickNda"))
  ) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  const auth = await assertViewerDownloadAsset({
    linkId: args.linkId,
    organizationId,
    viewId: args.viewId,
    assetToken,
  });
  if (
    link.audienceType === "GROUP" &&
    !(await groupAccessStillValid({
      audienceType: link.audienceType,
      groupId: link.groupId,
      viewerId: auth.view?.viewerId ?? null,
      organizationId,
    }))
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "You don't have permission to access this content.",
    });
  }
  return { organizationId, viewId: auth.viewId };
}

/** 23h freshness window; identity is the proven Viewer row behind the
 *  session - an unverified email claim must not adopt another's history. */
async function loadViewerIdentity(
  viewId: string,
  linkId: string,
): Promise<string | null> {
  const view = await db.query.View.findFirst({
    columns: {
      viewedAt: true,
      viewerId: true,
      verified: true,
    },
    where: { id: viewId, linkId, isArchived: false },
  });
  if (!view) {
    throw new ApiError({
      code: "not_found",
      message: "View session not found",
    });
  }
  if (!isViewSessionFresh(view.viewedAt)) {
    throw new ApiError({
      code: "forbidden",
      message: "View session has expired. Please reopen the link.",
    });
  }
  return view.verified ? view.viewerId || null : null;
}

export async function listViewerDownloads(
  request: NextRequest,
  linkId: string,
) {
  const urlParams = request.nextUrl.searchParams;
  const viewId = urlParams.get("viewId");
  const { organizationId, viewId: sessionViewId } = await requireViewerSession({
    request,
    linkId,
    viewId,
  });
  const limit = Math.min(
    Math.max(Number(urlParams.get("limit")) || 50, 1),
    100,
  );
  // Only a proven viewer sees jobs across views; `emailTo` is a delivery
  // address, never identity (typing it must not list someone's downloads).
  const viewerId = await loadViewerIdentity(sessionViewId, linkId);
  // The select is the list DTO plus the one field ownership reads; casting it
  // to the full DownloadRow would hide a future missing column.
  type ViewerDownloadListRow = DownloadJsonRow &
    Pick<DownloadRow, "requestedBy">;
  const rows: ViewerDownloadListRow[] =
    await db.query.BulkDownloadArchive.findMany({
      columns: {
        id: true,
        organizationId: true,
        status: true,
        requestedBy: true,
        requesterType: true,
        dataroomId: true,
        zipFileName: true,
        bucket: true,
        region: true,
        provider: true,
        endpoint: true,
        credentialId: true,
        keyPrefix: true,
        forcePathStyle: true,
        fileCount: true,
        processedItems: true,
        totalItems: true,
        progressPct: true,
        artifactExpiresAt: true,
        accessExpiresAt: true,
        createdAt: true,
        failureCode: true,
        emailTo: true,
      },
      where: {
        RAW: (t) => {
          const base = andAll(
            eq(t.organizationId, organizationId),
            eq(t.requesterType, "VIEWER"),
            eq(t.linkId, linkId),
          );
          // `sessionViewId` is always present, so the alternation is never empty.
          const identityOr = orAll(
            eq(t.viewId, sessionViewId),
            ...(viewerId ? [eq(t.requestedBy, viewerId)] : []),
          );
          return andAll(base, identityOr);
        },
      },
      orderBy: (t) => [desc(t.createdAt), desc(t.id)],
      limit,
    });

  return NextResponse.json({
    downloads: rows.map((r) => ({
      ...toDownloadJson(r),
      isOwner: viewerDownloadIsOwner(r, viewerId),
    })),
  });
}

export async function viewerDownloadUrl(
  request: NextRequest,
  linkId: string,
  jobId: string,
) {
  const urlParams = request.nextUrl.searchParams;
  const viewId = urlParams.get("viewId");
  const downloadActionId = parseDownloadActionId(
    urlParams.get("downloadActionId"),
  );
  const eventTime = parseEventTime(urlParams.get("eventTime"));
  const { organizationId, viewId: sessionViewId } = await requireViewerSession({
    request,
    linkId,
    viewId,
  });
  const urlViewerId = await loadViewerIdentity(sessionViewId, linkId);
  const row = await loadDownloadRow(jobId, organizationId);
  let decision = await canAccessViewerDownload({
    row,
    organizationId,
    linkId,
    viewId: sessionViewId,
  });
  // Fallback for the same strongly-identified viewer after viewId rotation.
  // Only the authenticated identity counts: `emailTo` is a typed delivery
  // address, never proof of who is asking.
  if (!decision.ok && row) {
    const sameLink =
      row.linkId === linkId && row.organizationId === organizationId;
    const sameIdentity = viewerDownloadIsOwner(row, urlViewerId);
    if (sameLink && sameIdentity && row.linkId && row.viewId) {
      // Re-validate the base gate (COMPLETED/expiry/revoked) against the row's
      // own session; session binding is already proven via verified identity.
      const fallback = await canAccessViewerDownload({
        row,
        organizationId,
        linkId: row.linkId,
        viewId: row.viewId,
      });
      if (fallback.ok) decision = { ok: true, row: fallback.row };
    }
  }
  if (!decision.ok) throw accessDecisionError(decision);
  const ready = decision.row;
  await assertManifestAllowed({
    linkId,
    sessionViewId,
    organizationId,
    row: ready,
  });
  const { url } = await signArchiveDownload(ready);

  waitUntil(
    recordZipDownload({
      row: ready,
      sessionViewId,
      downloadActionId,
      eventTime,
      request,
    }).catch((err: unknown) =>
      console.error("[downloads] viewer zip analytics failed:", err),
    ),
  );
  waitUntil(
    emitWebhook({
      tx: db,
      organizationId,
      eventIdSeed: `link-downloaded:${downloadActionId ?? ready.id}`,
      operation: { object: "link", action: "downloaded" },
      record: {
        organization_id: organizationId,
        link: { id: linkId },
        download: { id: ready.id },
        dataroom_id: ready.dataroomId ?? null,
      },
    }).catch((error: unknown) =>
      console.error("[downloads] link.downloaded emit failed:", error),
    ),
  );

  return NextResponse.json({ url, fileName: ready.zipFileName });
}

async function assertManifestAllowed(opts: {
  linkId: string;
  sessionViewId: string;
  organizationId: string;
  row: DownloadRow;
}): Promise<void> {
  // Fail closed: an unreadable manifest means the re-check can't pass.
  let manifest: Awaited<ReturnType<typeof loadDownloadManifest>>;
  try {
    manifest = await loadDownloadManifest(opts.row.id, opts.organizationId);
  } catch (error) {
    console.error("[view-download] manifest load failed:", error);
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to authorize download",
    });
  }
  if (!manifest || manifest.items.length === 0) {
    throw new ApiError({
      code: "not_found",
      message: "Download manifest unavailable",
    });
  }
  const items = manifest.items;
  const link = await db.query.Link.findFirst({
    columns: {
      allowDownload: true,
      audienceType: true,
      groupId: true,
      dataRoomId: true,
      organizationId: true,
      enableWatermark: true,
      watermarkConfigJson: true,
    },
    where: { id: opts.linkId, organizationId: opts.organizationId },
    with: {
      watermarkConfig: { columns: { watermarkConfig: true } },
    },
  });
  if (!link) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  await assertLinkGroupAvailable(link);

  // A ZIP is stamped once at build time: refuse to serve it under a policy it
  // was not built with (changed watermark settings, or a now-invalid config).
  const currentWatermark = link.enableWatermark
    ? getWatermarkConfig(link)
    : null;
  if (link.enableWatermark && !currentWatermark) {
    throw new ApiError({
      code: "conflict",
      message:
        "Watermark settings changed since this export was prepared. Request a new export.",
    });
  }
  let storedWatermark: ReturnType<typeof coerceWatermark>;
  try {
    storedWatermark = coerceWatermark(
      await loadDownloadWatermark(opts.row.id, opts.organizationId),
    );
  } catch {
    throw new ApiError({
      code: "conflict",
      message:
        "Watermark settings changed since this export was prepared. Request a new export.",
    });
  }
  if (
    zipWatermarkPolicyMismatch({
      current: downloadZipWatermarkPolicy(currentWatermark),
      stored: storedWatermark,
    })
  ) {
    throw new ApiError({
      code: "conflict",
      message:
        "Watermark settings changed since this export was prepared. Request a new export.",
    });
  }
  const view = await db.query.View.findFirst({
    columns: { groupId: true, viewerId: true },
    where: { id: opts.sessionViewId, linkId: opts.linkId },
  });
  if (
    link.audienceType === "GROUP" &&
    !(await groupAccessStillValid({
      audienceType: link.audienceType,
      groupId: link.groupId,
      viewerId: view?.viewerId ?? null,
      organizationId: opts.organizationId,
    }))
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "You don't have permission to access this content.",
    });
  }

  const nodeIds = [
    ...new Set(
      items
        .map((i) => i.sourceNodeId)
        .filter((id): id is string => typeof id === "string"),
    ),
  ];
  if (nodeIds.length === 0 && items.length > 0) {
    throw new ApiError({
      code: "not_found",
      message: "The source content is no longer available",
    });
  }
  const nodes = await db.query.node.findMany({
    columns: {
      id: true,
      parentId: true,
      status: true,
      dataRoomId: true,
      spaceType: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, nodeIds),
          eq(t.organizationId, link.organizationId),
        ),
    },
    with: { document: { columns: { downloadOnly: true } } },
  });
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const ancestorIds = await collectAncestorIds(
    nodes.map((node) => ({ id: node.id, parentId: node.parentId ?? null })),
    link.organizationId,
  );
  // Revoked ancestors must also block fetch, not just revoked nodes.
  const checkIds = [...new Set([...nodeIds, ...ancestorIds])];
  const downloadOnlyByNodeId = new Map<string, boolean>();
  for (const node of nodes as Array<{
    id: string;
    document?: { downloadOnly: boolean | null } | null | undefined;
  }>) {
    if (node.document?.downloadOnly === true)
      downloadOnlyByNodeId.set(node.id, true);
  }
  const perms = await resolveLinkDownloads({
    linkId: opts.linkId,
    dataRoomId: link.dataRoomId ?? "",
    audienceType: link.audienceType,
    viewGroupId: view?.groupId ?? null,
    linkGroupId: link.groupId ?? null,
    nodeIds: checkIds,
    linkAllowDownload: link.allowDownload ?? false,
    downloadOnlyByNodeId,
  });
  for (const item of items) {
    const nodeId = item.sourceNodeId;
    if (!nodeId) {
      throw new ApiError({
        code: "not_found",
        message: "The source content is no longer available",
      });
    }
    const node = nodeById.get(nodeId);
    const placedInLinkScope = node
      ? link.dataRoomId
        ? node.spaceType === "DATAROOM" && node.dataRoomId === link.dataRoomId
        : node.spaceType === "LIBRARY"
      : false;
    if (!node || node.status !== "active" || !placedInLinkScope) {
      throw new ApiError({
        code: "not_found",
        message: "The source content is no longer available",
      });
    }
    const stillAllowed =
      perms.documentPermissionMap.get(nodeId) === true ||
      perms.folderPermissionMap.get(nodeId) === true;
    if (!stillAllowed) {
      throw new ApiError({
        code: "not_found",
        message: "The source content is no longer available",
      });
    }
  }
}

async function collectAncestorIds(
  nodes: Array<{ id: string; parentId: string | null }>,
  organizationId: string,
): Promise<string[]> {
  const seedIds = [
    ...new Set(
      nodes
        .map((node) => node.parentId)
        .filter((parentId): parentId is string => parentId != null),
    ),
  ];
  if (seedIds.length === 0) return [];
  const { rows } = await db.execute<{ id: string }>(
    sql`WITH RECURSIVE up AS (
      SELECT id, "parentId", 0 AS depth FROM node
      WHERE id IN (${sqlTextList(seedIds)}) AND "organizationId" = ${organizationId}
      UNION ALL
      SELECT n.id, n."parentId", u.depth + 1 FROM node n
      JOIN up u ON n.id = u."parentId"
      WHERE n."organizationId" = ${organizationId} AND u.depth < 64
    ) SELECT id FROM up`,
  );
  return [...new Set(rows.map((r) => r.id))];
}
