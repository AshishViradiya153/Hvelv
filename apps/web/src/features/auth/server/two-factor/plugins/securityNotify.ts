import "server-only";

import { db, eq } from "@hvelv/db";
import { Member } from "@hvelv/db/schema";

import { plainBodyText } from "@/features/notifications";
import {
  encodeBody,
  notifySecurityAlert,
  resolveAdminIds,
  type NotificationBodyKey,
} from "@/features/notifications/server";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

/** User: first-person copy. Admins: third-person naming the user. Never throws. */
export async function notifyAccountSecurityEvent(args: {
  userId: string;
  bodyKey: NotificationBodyKey;
  dedupeKey: string;
  deepLink?: string | undefined;
}): Promise<void> {
  try {
    const [memberships, user] = await Promise.all([
      db
        .select({ organizationId: Member.organizationId })
        .from(Member)
        .where(eq(Member.userId, args.userId)),
      db.query.User.findFirst({
        columns: { name: true, email: true },
        where: { id: args.userId },
      }),
    ]);
    if (memberships.length === 0) {
      console.warn(
        "Account security event for user with no org memberships; alert skipped",
        { userId: args.userId, bodyKey: args.bodyKey },
      );
      return;
    }

    const affected = (user?.name ?? "").trim() || user?.email || "";
    const deepLink = args.deepLink ?? accountRoutes.security;
    const userBody = encodeBody(args.bodyKey, {});
    // The event travels as the body key enum; the admin message is
    // translated at render, never stored as English prose.
    const adminBody = encodeBody("securityEventAdmin", {
      name: plainBodyText(affected),
      event: args.bodyKey,
    });

    await Promise.all(
      memberships.map(async ({ organizationId }) => {
        const admins = await resolveAdminIds(db, organizationId);
        const adminRecipients = [...new Set(admins)].filter(
          (id) => id !== args.userId,
        );

        await Promise.all([
          notifySecurityAlert({
            organizationId,
            userIds: [args.userId],
            body: userBody,
            deepLink,
            dedupeKey: args.dedupeKey,
          }),
          ...(adminRecipients.length > 0
            ? [
                notifySecurityAlert({
                  organizationId,
                  userIds: adminRecipients,
                  body: adminBody,
                  deepLink,
                  dedupeKey: `${args.dedupeKey}:admin`,
                }),
              ]
            : []),
        ]);
      }),
    );
  } catch (error) {
    console.error("Account security notification failed:", error);
  }
}
