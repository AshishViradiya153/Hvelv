import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { withAuth } from "@/features/auth/server";
import {
  analyticsProofCookieName,
  proofCookieMaxAge,
  verifyAnalyticsProof,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { isPartitionedEmbedContext } from "@/lib/api/httpOnlyCookie";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import { isProduction } from "@/lib/env/envAccessors";

const bodySchema = z.object({
  proof: z.string().min(1),
});

async function handleSetAnalyticsProof(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "analytics-proof",
      limit: 60,
      windowSeconds: 60,
    });

    const parsed = bodySchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid analytics proof request.",
      });
    }

    const verified = verifyAnalyticsProof(parsed.data.proof);
    if (!verified.ok) {
      throw new ApiError({
        code: "unauthorized",
        message: "Invalid or expired analytics proof.",
      });
    }

    const response = NextResponse.json({ ok: true });
    const partitioned = isPartitionedEmbedContext(request);
    const maxAge = proofCookieMaxAge(
      verified.payload.exp,
      Math.floor(Date.now() / 1000),
    );
    response.cookies.set(
      analyticsProofCookieName(verified.payload.linkId),
      parsed.data.proof,
      partitioned
        ? {
            path: "/",
            httpOnly: true,
            secure: true,
            sameSite: "none" as const,
            partitioned: true,
            maxAge,
          }
        : {
            path: "/",
            httpOnly: true,
            secure: isProduction(),
            sameSite: "lax" as const,
            maxAge,
          },
    );
    return response;
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(handleSetAnalyticsProof, { scope: "public" });
