import type { MemberRole } from "@hvelv/db";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import {
  buildLinkPresetsEtag,
  getAllPresets,
  getLinkPresetsVersion,
} from "@/features/content/server/queries/links/linkPresets";
import { assertLinkProtectionPermission } from "@/features/links/server/links.service";
import { createLinkPresetCore } from "@/features/links/server/status/linkPresetCrud";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  type LinkPresetListRow,
  type LinkPresetListRowPayload,
  type LinkPresetSummary,
} from "@hvelv/shared/api/schemas/link-presets";
import { createLinkPresetSchema } from "@hvelv/shared/api/schemas/v1-writes";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { mapLinkPresetInput } from "@/features/links/shared/presets/linkPresetInput";
import { ApiError } from "@/lib/api/errors";
import { etagSnapshot } from "@/lib/api/etagSnapshot";
import { readJsonBody } from "@/lib/api/utils";
import { uploadWatermarkImage } from "@/lib/utils/watermark/watermarkImageUpload";

async function listLinkPresetsCore(
  request: NextRequest,
  organizationId: string,
): Promise<
  | { notModified: true; etag: string }
  | {
      notModified: false;
      linkPresets: LinkPresetListRow[];
      etag: string;
    }
> {
  const snapshot = await etagSnapshot({
    ifNoneMatch: request.headers.get("if-none-match"),
    readVersion: () => getLinkPresetsVersion(organizationId),
    buildEtag: buildLinkPresetsEtag,
    fetchRows: () => getAllPresets({ organizationId }),
  });
  if (snapshot.notModified) {
    return { notModified: true, etag: snapshot.etag };
  }
  return {
    notModified: false,
    linkPresets: snapshot.rows,
    etag: snapshot.etag,
  };
}

export async function listLinkPresetsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  const result = await listLinkPresetsCore(request, context.organizationId);
  if (result.notModified) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: result.etag,
        "Cache-Control": "private, no-cache",
      },
    });
  }
  const payload: LinkPresetListRowPayload = {
    linkPresets: result.linkPresets,
    total: result.linkPresets.length,
    etag: result.etag,
  };
  return NextResponse.json(
    { data: payload },
    {
      headers: {
        ETag: result.etag,
        "Cache-Control": "private, no-cache",
      },
    },
  );
}

async function createLinkPresetWithCore(args: {
  organizationId: string;
  userId: string;
  role: MemberRole;
  data: ReturnType<typeof createLinkPresetSchema.parse>;
}): Promise<LinkPresetSummary> {
  const { organizationId } = args;
  // Same protection gate as dashboard preset create (throws ApiError 403).
  assertLinkProtectionPermission(
    { role: args.role },
    mapLinkPresetInput(args.data),
    "create",
  );

  const watermarkImage = await uploadWatermarkImage(
    args.data.watermark_image,
    organizationId,
  );

  // Cap + insert run inside createLinkPresetCore in one tx (cap lock + recount).
  const result = await createLinkPresetCore(
    organizationId,
    {
      ...mapLinkPresetInput(args.data),
      name: args.data.name,
      watermarkImage,
    },
    {
      userId: args.userId,
      scope: contentScopeForRole(args.role),
    },
  );

  if (!result.ok) {
    if (result.error === "bad_request") {
      throw new ApiError({
        code: "bad_request",
        message: result.message,
      });
    }
    throw new ApiError({
      code: "internal_server_error",
      message: result.message,
    });
  }
  return result.data;
}

export async function createLinkPresetV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const body = await readJsonBody(request);
  const data = createLinkPresetSchema.parse(body);
  const created = await createLinkPresetWithCore({
    organizationId: context.organizationId,
    userId: actor.userId,
    role: actor.role,
    data,
  });
  return NextResponse.json(
    { data: { id: created.id, name: created.name } },
    { status: 201 },
  );
}
