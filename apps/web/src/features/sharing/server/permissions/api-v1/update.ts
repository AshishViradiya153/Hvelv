import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { documentIdSchema, folderIdSchema } from "@hvelv/shared/lib/ids";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toLinkPermission } from "@/features/sharing/server/permissions/api-v1/schema";
import {
  listLinkPermissions,
  updateLinkPermissions,
} from "@/features/sharing/server/permissions/link-permissions.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";

export const updatePermissionsBodySchema = z
  .object({
    permissions: z
      .array(
        z
          .object({
            documentId: documentIdSchema.optional(),
            folderId: folderIdSchema.optional(),
            canView: z.boolean(),
            canDownload: z.boolean(),
          })
          .refine((v) => Boolean(v.documentId || v.folderId), {
            error: "documentId or folderId is required",
          })
          .refine((v) => !(v.documentId && v.folderId), {
            error: "Provide documentId or folderId, not both",
          }),
      )
      .min(1)
      .max(200)
      .describe("Permission grants to apply."),
  })
  .strict();

export async function updateLinkPermissionsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const body = updatePermissionsBodySchema.parse(await readJsonBody(request));
  const result = await updateLinkPermissions(
    actorFromApiKey(context),
    id,
    body.permissions,
  );
  if (!result) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  const permissions = await listLinkPermissions(actorFromApiKey(context), id);
  return NextResponse.json({
    data: (permissions ?? []).map(toLinkPermission),
    meta: { updated: result.updated },
  });
}
