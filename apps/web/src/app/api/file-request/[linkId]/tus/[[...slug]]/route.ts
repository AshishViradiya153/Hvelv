import "server-only";

import type { NextRequest } from "next/server";

import { handleAndReturnError } from "@/lib/api/errors";
import { handleTus } from "@/lib/api/handlers/file-request/tus";
import { requestId } from "@/lib/api/utils";

async function handleTusRoute(
  req: NextRequest,
  ctx: { params: Promise<{ linkId: string }> },
) {
  try {
    const { linkId } = await ctx.params;
    return await handleTus(req, { linkId });
  } catch (error: unknown) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(req.headers),
      method: req.method,
      url: req.nextUrl.pathname,
    });
  }
}

export const GET = handleTusRoute;
export const POST = handleTusRoute;
export const PATCH = handleTusRoute;
export const DELETE = handleTusRoute;
export const OPTIONS = handleTusRoute;
export const HEAD = handleTusRoute;
