/* @license Enterprise */

import {
  buildWatermarksEtag,
  getWatermarks,
  getWatermarksVersion,
} from "@/features/content/server/queries/shared/watermarks";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { etagSnapshot } from "@/lib/api/etagSnapshot";

/** Full catalog with ETag / 304 - client paginates. */
async function listWatermarkConfigsCore(
  request: NextRequest,
  organizationId: string,
) {
  const snapshot = await etagSnapshot({
    ifNoneMatch: request.headers.get("if-none-match"),
    readVersion: () => getWatermarksVersion(organizationId),
    buildEtag: buildWatermarksEtag,
    fetchRows: () => getWatermarks({ organizationId }),
  });
  return snapshot;
}

export async function listWatermarkConfigsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  const snapshot = await listWatermarkConfigsCore(
    request,
    context.organizationId,
  );
  if (snapshot.notModified) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: snapshot.etag,
        "Cache-Control": "private, no-cache",
      },
    });
  }
  const { rows: watermarkConfigs, etag } = snapshot;
  return NextResponse.json(
    { data: { watermarkConfigs, total: watermarkConfigs.length, etag } },
    {
      headers: {
        ETag: etag,
        "Cache-Control": "private, no-cache",
      },
    },
  );
}
