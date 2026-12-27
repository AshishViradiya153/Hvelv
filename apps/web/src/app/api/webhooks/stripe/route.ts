/* @license Enterprise */

import type { NextRequest } from "next/server";

import { processStripeWebhook } from "@/features/billing/server";
import { readCappedText } from "@/lib/api/bodyLimit";
import { handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

export async function POST(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "webhooks-stripe",
      limit: 600,
      windowSeconds: 60,
      failClosed: true,
    });
    const rawBody = await readCappedText(request);
    const signature = request.headers.get("stripe-signature");
    const result = await processStripeWebhook(rawBody, signature);
    return Response.json(result);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
