import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { and, db, eq } from "@hvelv/db";
import { BulkDownloadArchive } from "@hvelv/db/schema";

import {
  actorFromApiKey,
  assertNotLinkScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { recordDownloadAudit } from "@/features/viewer/server/downloads/notify/downloadAudit";
import {
  accessDecisionError,
  assertManifestAccessible,
  canAccessDownload,
  hasDownloadPermission,
  loadDownloadManifest,
} from "@/features/viewer/server/downloads/request/canAccessDownload";
import { signArchiveDownload } from "@/features/viewer/server/downloads/request/signArchiveDownload";
import { teamRowDenial } from "@/features/viewer/server/downloads/request/teamRowAccess";
import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { BROWSER_PRESIGN_TTL_SEC } from "@/lib/storage/signedUrl";

export async function downloadExportV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  const id = routeParam(params, "id");
  const [row] = await db
    .select()
    .from(BulkDownloadArchive)
    .where(
      and(
        eq(BulkDownloadArchive.id, id),
        eq(BulkDownloadArchive.organizationId, actor.organizationId),
      ),
    )
    .limit(1);
  if (!row) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  assertNotLinkScoped(actor, "Not found");
  const denial = teamRowDenial(
    row,
    {
      organizationId: actor.organizationId,
      userId: actor.userId,
      scope: actor.scope,
      dataroomIds: actor.dataroomIds,
    },
    { allowRoomlessPersonal: false },
  );
  if (denial) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  if (row.dataroomId) {
    const visible = await roomVisibleToActor(row.dataroomId, {
      userId: actor.userId,
      scope: actor.scope,
    });
    if (!visible) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
  }
  // A hidden row answers 404 before a role ever answers 403.
  if (!hasDownloadPermission(actor.role, row.scopeType)) {
    throw new ApiError({
      code: "forbidden",
      message: "This API key's role cannot perform this operation",
    });
  }
  if (row.status !== "COMPLETED" || !row.zipKey || !row.zipFileName) {
    if (row.status === "QUEUED" || row.status === "RUNNING") {
      throw new ApiError({ code: "conflict", message: "Export is not ready" });
    }
    // Terminal or unusable: the shared gate answers with the right code
    // (410 gone for failed/expired/revoked/cancelled), like every other door.
    const terminal = await canAccessDownload({
      row,
      organizationId: actor.organizationId,
    });
    if (!terminal.ok) throw accessDecisionError(terminal);
    throw new ApiError({ code: "conflict", message: "Export is not ready" });
  }
  // Same gates as the team download route: expiry/revocation, VIEWER-job
  // exclusion, scope liveness, and the fetch-time manifest recheck.
  const decision = await canAccessDownload({
    row,
    organizationId: actor.organizationId,
  });
  if (!decision.ok) throw accessDecisionError(decision);
  const manifest = await loadDownloadManifest(row.id, actor.organizationId);
  await assertManifestAccessible({
    manifest,
    organizationId: actor.organizationId,
    // A contacts export is one generated file and has no manifest by design.
    requireManifest: row.scopeType !== "CONTACTS_EXPORT",
    resolveAccessibleIds: (ids) =>
      filterAccessibleDocuments(
        {
          userId: actor.userId,
          organizationId: actor.organizationId,
          role: actor.role,
        },
        ids,
      ),
  });
  const signed = await signArchiveDownload(decision.row);
  await recordDownloadAudit({
    organizationId: actor.organizationId,
    dataroomId: row.dataroomId,
    jobId: row.id,
    action: "DOWNLOAD_DOWNLOADED",
    actor: {
      id: actor.userId,
      email: context.userEmail,
      type: "USER",
    },
    fileCount: row.fileCount ?? undefined,
    exportTitle: row.exportTitle ?? row.zipFileName,
    scopeType: row.scopeType,
    req: request,
  });
  return NextResponse.json({
    data: {
      id: row.id,
      downloadUrl: signed.url,
      // The URL's lifetime, not the artifact's: the presigned link is short.
      expiresAt: new Date(
        Date.now() + BROWSER_PRESIGN_TTL_SEC * 1000,
      ).toISOString(),
      artifactExpiresAt: row.artifactExpiresAt?.toISOString() ?? null,
    },
  });
}
