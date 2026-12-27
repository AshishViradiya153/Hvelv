import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";

import { and, db, eq } from "@hvelv/db";
import { BulkDownloadArchive } from "@hvelv/db/schema";
import type { ExportFormat } from "@hvelv/shared/lib/exportFormat";

import {
  actorFromApiKey,
  assertNotLinkScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { isAdmin } from "@/features/auth/shared/roles";
import {
  contactsExport,
  contactsFilename,
} from "@/features/content/server/exports/contactsExport";
import {
  contentTypeFor,
  exportBody,
} from "@/features/content/server/exports/exportQuery";
import { getViewers } from "@/features/content/server/queries/viewers";
import {
  EXPORT_MAX_ROWS,
  NO_EXPORT_DATA_MESSAGE,
} from "@/features/content/shared/exports/exportColumns";
import { recordDownloadAudit } from "@/features/viewer/server/downloads/notify/downloadAudit";
import { hasDownloadPermission } from "@/features/viewer/server/downloads/request/canAccessDownload";
import { teamRowDenial } from "@/features/viewer/server/downloads/request/teamRowAccess";
import { resolveFreshExpiries } from "@/features/viewer/server/downloads/zip/ttl";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { bulkDownloadDataroomCore } from "@/lib/api/handlers/datarooms/[id]/download/bulk/handlers";
import { createExportBodySchema } from "@/lib/api/handlers/exports/schema";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { tzRequiredFromParams } from "@/lib/localization/apiTz";
import { deleteOrphanUpload } from "@/lib/storage/deleteOrphanUpload";
import { getOrgS3, withSse } from "@/lib/storage/s3Client";
import { buildOrgObjectKey } from "@/lib/storage/s3Key";
import { targetForPath, toFields } from "@/lib/storage/storageTarget";
import { emitWebhook } from "@/lib/webhooks/emit";

export async function createExportV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const body = createExportBodySchema.parse(await readJsonBody(request));
  const actor = actorFromApiKey(context);
  if (body.type === "contacts") {
    // Narrowed keys cannot mint org-wide contacts exports (fetch side has
    // the same rule; creation must not bypass it via the downloads path).
    assertNotLinkScoped(actor, "Not found");
    if (actor.dataroomIds) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    if (!isAdmin(actor.role)) {
      throw new ApiError({
        code: "forbidden",
        message: "This API key's role cannot perform this operation",
      });
    }
    return createContactsExport(request, context, actor, body.format);
  }
  // A whole-room archive is org-scoped: a link-scoped key would create a
  // linkId-less job it can never read back (and outside its link narrowing).
  assertNotLinkScoped(actor, "Not found");
  // The body was consumed above and bulkDownloadDataroom re-reads it, so
  // rebuild the request: keep audit headers (IP, UA, request id), drop framing.
  const auditHeaders = new Headers(request.headers);
  auditHeaders.set("content-type", "application/json");
  auditHeaders.delete("content-length");
  auditHeaders.delete("transfer-encoding");
  const fakeRequest = new NextRequest(
    new URL(`/api/internal/exports`, request.url).toString(),
    {
      method: "POST",
      headers: auditHeaders,
      // Omitted means the documented default (opt-in), not opt-out.
      body: JSON.stringify(
        body.emailOptIn !== undefined ? { emailOptIn: body.emailOptIn } : {},
      ),
    },
  );
  await resolveRoomForApiActor(actor, body.dataroomId, {
    requireQueueable: true,
  });
  const response = await bulkDownloadDataroomCore(
    fakeRequest,
    {
      organizationId: context.organizationId,
      userId: actor.userId,
      userEmail: context.userEmail,
      role: actor.role,
      organizationMetadata: context.organization.metadata,
      envelopeData: true,
    },
    { id: body.dataroomId },
  );
  const payload = (await response.json().catch(() => null)) as {
    data?: { jobId?: string | undefined } | undefined;
  } | null;
  // Never answer 201 with a null id: the caller could not poll or download.
  if (!payload?.data?.jobId) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to start the export",
    });
  }
  // Same body as POST /v1/datarooms/{id}/bulk-download (the queued-job shape):
  // one export representation regardless of the door used to start it.
  return NextResponse.json(payload, {
    status: 201,
    headers: { Location: `/api/internal/exports/${payload.data.jobId}` },
  });
}

async function createContactsExport(
  request: NextRequest,
  context: ApiKeyContext,
  actor: ReturnType<typeof actorFromApiKey>,
  format: ExportFormat,
) {
  // Same rule as every tabular export: never interpret dates in a silent
  // UTC default when the org has no timezone and the caller sent none.
  const timezone = tzRequiredFromParams(
    request.nextUrl.searchParams,
    context.organization.timezone,
  );
  // One bounded snapshot: no OFFSET walk and no count, so the artifact is
  // built from a single consistent read of the matching contacts.
  const exported = await getViewers({
    organizationId: actor.organizationId,
    callerUserId: actor.userId,
    callerMemberRole: actor.role,
    callerScope: actor.scope,
    scanLimit: EXPORT_MAX_ROWS,
  });
  // Same contract as the GET contacts export: never store an empty artifact.
  if (exported.viewers.length === 0) {
    throw new ApiError({
      code: "no_export_data",
      message: (await serverMsgTranslator())(NO_EXPORT_DATA_MESSAGE),
    });
  }
  // The timezone also stamps every date cell in the artifact.
  const builders = contactsExport(exported.viewers, {
    translate: await serverMsgTranslator(),
    timezone,
    // In-file truncation notice (session export parity): the API response
    // flag is invisible once the artifact is shared or re-processed.
    ...(exported.truncated
      ? {
          truncation: {
            exportedRows: exported.viewers.length,
            maxRows: EXPORT_MAX_ROWS,
          },
        }
      : {}),
  });
  const filename = contactsFilename(format);
  // Same body dispatch and content types as every other export.
  const content = await exportBody(format, builders);
  const contentType = contentTypeFor(format);
  // One retention rule for every export artifact (3 days, extended on demand).
  const artifactExpiresAt = resolveFreshExpiries().artifactExpiresAt;
  const jobId = crypto.randomUUID();
  // Under the org prefix: a root `exports/` key sits outside the prefix-scoped IAM policy (PUT denied).
  // Readers use the row's stored key, so pre-fix archives keep downloading.
  const { key } = buildOrgObjectKey({
    organizationId: actor.organizationId,
    organizationMetadata: context.organization.metadata,
    tail: `exports/${jobId}-${filename}`,
  });
  const target = targetForPath({
    organizationId: actor.organizationId,
    organizationMetadata: context.organization.metadata,
  });
  const { client, config } = await getOrgS3(actor.organizationId, key, {
    target,
  });
  await client.send(
    new PutObjectCommand(
      withSse(
        {
          Bucket: config.bucket,
          Key: key,
          Body: content,
          ContentType: contentType,
        },
        config,
      ),
    ),
  );
  // The row and its export.ready outbox event commit together: a crash
  // between them would lose the event forever (the object alone is not a job).
  let row: { id: string } | undefined;
  try {
    row = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(BulkDownloadArchive)
        .values({
          id: jobId,
          organizationId: actor.organizationId,
          status: "COMPLETED",
          requesterType: "USER",
          requestedBy: actor.userId,
          scopeType: "CONTACTS_EXPORT",
          exportTitle: "Contacts export",
          zipFileName: filename,
          zipKey: key,
          ...toFields(target),
          fileCount: exported.viewers.length,
          totalItems: exported.viewers.length,
          processedItems: exported.viewers.length,
          progressPct: 100,
          artifactExpiresAt,
        })
        .returning({ id: BulkDownloadArchive.id });
      await emitWebhook({
        tx,
        organizationId: actor.organizationId,
        eventIdSeed: `export-ready:${inserted?.id ?? jobId}`,
        operation: { object: "export", action: "ready" },
        record: {
          organization_id: actor.organizationId,
          export: {
            id: inserted?.id ?? jobId,
            type: "contacts",
            expires_at: artifactExpiresAt.toISOString(),
          },
        },
        userId: actor.userId,
      });
      return inserted;
    });
  } catch (error) {
    // The object is already PUT; a rolled-back row must reclaim it or the
    // (possibly customer-bucket) object orphans with no row to sweep by.
    await deleteOrphanUpload({
      organizationId: actor.organizationId,
      key,
      label: "contacts export row insert failed",
      target,
    }).catch(() => undefined);
    throw error;
  }
  // A contacts export is contact PII: creation is audited like a bulk export
  // reaching READY (the artifact is complete the moment this returns).
  await recordDownloadAudit({
    organizationId: actor.organizationId,
    jobId: row?.id ?? jobId,
    action: "DOWNLOAD_READY",
    actor: {
      id: actor.userId,
      email: context.userEmail,
      type: "USER",
    },
    fileCount: exported.viewers.length,
    exportTitle: "Contacts export",
    scopeType: "CONTACTS_EXPORT",
    detail: { format, truncated: exported.truncated === true },
    req: request,
  });

  return NextResponse.json(
    {
      data: {
        id: row?.id ?? jobId,
        type: "contacts",
        status: "completed",
        filename,
        totalItems: exported.viewers.length,
        truncated: exported.truncated,
      },
    },
    {
      status: 201,
      headers: { Location: `/api/internal/exports/${row?.id ?? jobId}` },
    },
  );
}

export async function getExportV1(
  _request: NextRequest,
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
  // Metadata only: signing here would count a download on every poll.
  // Clients mint the URL via GET /v1/exports/{id}/download.
  return NextResponse.json({
    data: {
      id: row.id,
      type: row.scopeType === "CONTACTS_EXPORT" ? "contacts" : "bulk-download",
      status: row.status.toLowerCase(),
      dataroomId: row.dataroomId,
      createdAt: row.createdAt.toISOString(),
      artifactExpiresAt: row.artifactExpiresAt?.toISOString() ?? null,
      downloadUrl: null,
    },
  });
}
