import type { MemberRole } from "@hvelv/db";

import { getLinkPreset as fetchLinkPreset } from "@/features/content/server/queries/links/linkPreset";
import {
  deleteLinkPresetCore,
  updateLinkPresetCore,
} from "@/features/links/server/status/linkPresetCrud";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { type LinkPresetSummary } from "@hvelv/shared/api/schemas/link-presets";
import { updateLinkPresetSchema } from "@hvelv/shared/api/schemas/v1-writes";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { mapLinkPresetInput } from "@/features/links/shared/presets/linkPresetInput";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { uploadWatermarkImage } from "@/lib/utils/watermark/watermarkImageUpload";

async function getLinkPresetCore(args: {
  organizationId: string;
  linkPresetId: string;
  role: MemberRole;
}) {
  const linkPreset = await fetchLinkPreset({
    linkPresetId: args.linkPresetId,
    organizationId: args.organizationId,
  });

  if (!linkPreset) {
    throw new ApiError({
      code: "not_found",
      message: "Link preset not found",
    });
  }

  // Recipient lists are manager-visible (mirrors the dashboard action):
  // redact rather than deny so lesser roles can still load the preset.
  return isAdmin(args.role)
    ? linkPreset
    : {
        ...linkPreset,
        allowList: [] as string[],
        denyList: [] as string[],
        enableAllowList: false,
        enableDenyList: false,
      };
}

export async function getLinkPresetV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const visible = await getLinkPresetCore({
    organizationId: context.organizationId,
    linkPresetId: routeParam(params, "id"),
    role: actor.role,
  });
  return NextResponse.json({ data: visible });
}

async function updateLinkPresetWithCore(args: {
  organizationId: string;
  linkPresetId: string;
  userId: string;
  role: MemberRole;
  data: ReturnType<typeof updateLinkPresetSchema.parse>;
}): Promise<LinkPresetSummary> {
  const watermarkImage = await uploadWatermarkImage(
    args.data.watermark_image,
    args.organizationId,
  );

  const result = await updateLinkPresetCore(
    args.organizationId,
    {
      ...mapLinkPresetInput(args.data),
      watermarkImage,
      id: args.linkPresetId,
    },
    {
      userId: args.userId,
      scope: contentScopeForRole(args.role),
    },
  );

  if (!result.ok) {
    throw new ApiError({
      code:
        result.error === "conflict"
          ? "conflict"
          : result.error === "forbidden"
            ? "forbidden"
            : result.error === "not_found"
              ? "not_found"
              : result.error === "bad_request"
                ? "bad_request"
                : "internal_server_error",
      message: result.message,
    });
  }
  return result.data;
}

export async function updateLinkPresetV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const body = await readJsonBody(request);
  const data = updateLinkPresetSchema.parse(body);
  const updated = await updateLinkPresetWithCore({
    organizationId: context.organizationId,
    linkPresetId: routeParam(params, "id"),
    userId: actor.userId,
    role: actor.role,
    data,
  });
  return NextResponse.json({ data: { id: updated.id, name: updated.name } });
}

async function deleteLinkPresetWithCore(args: {
  organizationId: string;
  linkPresetId: string;
}): Promise<void> {
  const result = await deleteLinkPresetCore(
    args.organizationId,
    args.linkPresetId,
  );
  if (!result.ok) {
    throw new ApiError({
      code: "not_found",
      message: result.message,
    });
  }
}

export async function deleteLinkPresetV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  await deleteLinkPresetWithCore({
    organizationId: context.organizationId,
    linkPresetId: routeParam(params, "id"),
  });
  return NextResponse.json({ data: { deleted: true } });
}
