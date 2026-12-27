import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { validateFileRequestUpload } from "@/features/sharing/server/file-requests/uploads/uploadShared";
import { isPublicId } from "@/features/sharing/shared/file-requests/destination/targets/fileRequestDestination";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { flushUploadBatch } from "@/lib/emails/uploadBatch";

const bodySchema = z.object({
  batchId: z.string().trim().min(1).max(128),
});

export async function handleUploadNotify(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
): Promise<NextResponse> {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!isPublicId(linkId)) {
      throw new ApiError({ code: "bad_request", message: "Invalid request" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "fr-upload-notify",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
    });
    const parsed = bodySchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      throw new ApiError({
        code: "unprocessable_entity",
        message: "Invalid request",
      });
    }

    const validated = await validateFileRequestUpload(request, { linkId });
    if (!validated.ok) {
      return validated.response;
    }

    const sent = await flushUploadBatch(linkId, parsed.data.batchId, {
      force: true,
    });

    return NextResponse.json({ ok: true, sent });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
