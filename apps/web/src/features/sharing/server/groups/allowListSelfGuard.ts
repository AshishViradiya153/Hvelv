import "server-only";

import { db } from "@hvelv/db";

import { isEmailMatched, type ApiActor } from "@/features/auth/server";
import { ApiError } from "@/lib/api/errors";

/** The actor cannot grant themselves admission via the allow-list. */
export async function assertNotSelfInAllowList(
  actor: ApiActor,
  allowList: string[],
): Promise<void> {
  if (allowList.length === 0) return;
  const actorUser = await db.query.User.findFirst({
    columns: { email: true },
    where: { id: actor.userId },
  });
  if (
    actorUser &&
    allowList.some((entry) => isEmailMatched(actorUser.email, entry))
  ) {
    throw new ApiError({
      code: "forbidden",
      message: "You cannot add yourself to a group allow-list",
    });
  }
}
