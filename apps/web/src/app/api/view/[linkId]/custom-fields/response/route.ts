import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withAuth } from "@/features/auth/server";
import { authorizeAssetRequest, saveResponses } from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";

const MAX_FIELD_RESPONSES = 500;

const customFieldResponseSchema = z.object({
  viewId: z.string().min(1),
  assetToken: z.string().min(1),
  responses: z
    .array(
      z.object({
        identifier: z.string().min(1).max(200),
        label: z.string().min(1).max(500),
        response: z.string().max(10_000),
      }),
    )
    .max(MAX_FIELD_RESPONSES),
});

async function handleCustomFieldResponse(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    await enforcePublicRateLimit({
      request,
      bucket: "view-custom-fields",
      limit: 20,
      windowSeconds: 60,
      secondaryId: linkId,
    });
    if (!linkId) {
      throw new ApiError({
        code: "not_found",
        message: "Link is no longer available.",
      });
    }

    const body = await readJsonBody(request);
    const { viewId, responses, assetToken } =
      customFieldResponseSchema.parse(body);

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: null,
      assetToken,
      expectedViewId: viewId,
      allowPreview: false,
    });
    if (!authorized.ok) return authorized.response;

    await saveResponses({
      linkId,
      viewId,
      organizationId: authorized.organizationId,
      answers: responses,
    });

    return NextResponse.json({
      success: true,
      message: "Custom field responses saved successfully",
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(handleCustomFieldResponse, { scope: "public" });
