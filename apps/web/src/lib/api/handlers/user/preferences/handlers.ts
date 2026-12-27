import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { getUserPrefs } from "@/lib/actions/userPrefs";
import type { UserSessionContext } from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";

export async function getUserPreferences(
  _request: NextRequest,
  _context: UserSessionContext,
) {
  const result = await getUserPrefs();

  if (!result.success) {
    throw new ApiError({
      code: "internal_server_error",
      message: result.error || "Failed to fetch user preferences",
    });
  }

  return NextResponse.json(result.data);
}
