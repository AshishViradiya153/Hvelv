import "server-only";

import { db } from "@hvelv/db";

import { notifyUsers } from "@/features/notifications/server/notify";

export async function notifySecurityAlert(input: {
  organizationId: string;
  userIds: string[];
  body?: string | null | undefined;
  deepLink: string;
  dedupeKey: string;
}): Promise<void> {
  if (input.userIds.length === 0) return;
  await notifyUsers(db, {
    organizationId: input.organizationId,
    dataRoomId: null,
    kind: "SECURITY_ALERT",
    userIds: input.userIds,
    body: input.body ?? null,
    deepLink: input.deepLink,
    dedupeKey: input.dedupeKey,
  });
}
