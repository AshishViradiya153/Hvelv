import type { NextRequest } from "next/server";

import { processResendWebhook } from "@/features/sharing/server";
import { readCappedText } from "@/lib/api/bodyLimit";
import { handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

export async function POST(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "webhooks-resend",
      limit: 60,
      windowSeconds: 60,
      failClosed: true,
    });
    const rawBody = await readCappedText(request);
    const result = await processResendWebhook(rawBody, {
      id: request.headers.get("svix-id"),
      timestamp: request.headers.get("svix-timestamp"),
      signature: request.headers.get("svix-signature"),
    });
    return Response.json(result);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
