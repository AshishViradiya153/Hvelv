import { NextRequest } from "next/server";

import { safeInviteFlag } from "@/features/auth";
import { withAuth } from "@/features/auth/server";
import { handleAndReturnError } from "@/lib/api/errors";
import {
  getOrg,
  resolveOrganizationGet,
} from "@/lib/api/handlers/organizations/handlers";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { privateResponse, requestId } from "@/lib/api/utils";

const authenticatedGet = withAuth(getOrg, { scope: "org" });

export async function GET(request: NextRequest) {
  const rid = requestId(request.headers);
  try {
    const slugParam = request.nextUrl.searchParams.get("slug")?.trim();
    if (
      safeInviteFlag(request.nextUrl.searchParams.get("invite")) &&
      slugParam
    ) {
      // Per-IP bucket first: the per-slug bucket alone leaves enumeration free.
      await enforcePublicRateLimit({
        request,
        bucket: "org-preview-ip",
        limit: 30,
        windowSeconds: 60,
      });
      await enforcePublicRateLimit({
        request,
        bucket: "org-preview",
        limit: 10,
        windowSeconds: 60,
        secondaryId: slugParam,
      });
    }
    const inviteResponse = await resolveOrganizationGet(request);
    if (inviteResponse) {
      inviteResponse.headers.set("X-Request-Id", rid);
      return privateResponse(inviteResponse);
    }

    return await authenticatedGet(request);
  } catch (error) {
    return privateResponse(
      handleAndReturnError(error, new Headers(), {
        method: request.method,
        url: request.nextUrl.pathname,
        requestId: rid,
      }),
    );
  }
}
