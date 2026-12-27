import { NextResponse, type NextRequest } from "next/server";

import { withAuth } from "@/features/auth/server";
import { getSuggestedStorageRegion } from "@/lib/actions/region";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";

/** Read-only geo lookup; a GET route, never a client->Server Action POST. */
async function handleRegionSuggest(request: NextRequest) {
  await enforcePublicRateLimit({
    request,
    bucket: "region-suggest",
    limit: 60,
    windowSeconds: 60,
  });
  return NextResponse.json({ region: await getSuggestedStorageRegion() });
}

export const GET = withAuth(handleRegionSuggest, { scope: "public" });
