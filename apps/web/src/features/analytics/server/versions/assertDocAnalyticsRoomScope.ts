import { safeTrimOrUndefined } from "@hvelv/shared/lib/safeTrim";

import "server-only";

import { assertRoomScope } from "@/features/analytics/server/dataroom/params/assertRoomScope";
import type { ApiActor } from "@/features/auth/server";
import { ApiError } from "@/lib/api/errors";
import { excludedRoomIds } from "@/lib/api/roomExclusion";

export type RoomScopeActor = Pick<
  ApiActor,
  "userId" | "role" | "scope" | "dataroomIds"
>;
export type DocumentRoomScopeResult = {
  dataroomId?: string | undefined;
  groupId?: string | undefined;
};

export async function assertDocAnalyticsRoomScope(
  organizationId: string,
  searchParams: URLSearchParams,
  actor: RoomScopeActor,
): Promise<DocumentRoomScopeResult> {
  const dataroomId = safeTrimOrUndefined(searchParams.get("dataroomId"));
  const groupId = safeTrimOrUndefined(searchParams.get("groupId"));

  if (groupId && !dataroomId) {
    throw new ApiError({
      code: "bad_request",
      message: "groupId requires dataroomId",
    });
  }

  const excluded = await excludedRoomIds(actor);

  if (!dataroomId && (actor.dataroomIds !== null || excluded.length > 0)) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }

  if (dataroomId) {
    await assertRoomScope({
      dataroomId,
      organizationId,
      groupId,
    });
    const roomAllowed =
      (!actor.dataroomIds || actor.dataroomIds.includes(dataroomId)) &&
      !excluded.includes(dataroomId);
    if (!roomAllowed) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
  }

  return { dataroomId, groupId };
}
