import { z } from "zod";

import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import { hasEmailChannel } from "@/features/notifications/emailKinds";
import { PAGE_MAX } from "@/features/notifications/limits";
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_KINDS,
} from "@/features/notifications/shared/kinds.ts";

export const notificationCursorSchema = z.object({
  createdAt: z.iso.datetime(),
  id: z.uuid(),
  sig: z.string().min(1).max(64).optional(),
});

export type NotificationCursor = z.infer<typeof notificationCursorSchema>;

export const notificationFilterSchema = z.enum(NOTIFICATION_CATEGORIES);

export const notificationKindSchema = z.enum(NOTIFICATION_KINDS);

export const notificationsQuerySchema = notificationCursorSchema
  .extend({
    limit: z.coerce.number().int().min(1).max(PAGE_MAX).optional(),
    category: z.array(notificationFilterSchema).max(7).optional(),
    unreadOnly: z
      .enum(["true", "false"])
      .transform((v) => v === "true")
      .optional(),
    since: z.iso.datetime().optional(),
  })
  .partial()
  .refine(
    (v) =>
      (v.createdAt === undefined) === (v.id === undefined) &&
      (v.createdAt === undefined) === (v.sig === undefined),
    {
      // Same message as a bad signature in the read path: clients recover
      // from a stale cursor by matching one stable string.
      error: "Invalid cursor",
    },
  );

export const markReadSchema = z.object({
  organizationId: organizationIdSchema,
  ids: z.array(z.string().min(1)).min(1).max(100),
});

export const threadKeySchema = z.object({
  organizationId: organizationIdSchema,
  subscriptionKey: z.string().min(1).max(300),
});

export const kindChannelsSchema = z.object({
  kind: notificationKindSchema,
  inApp: z.boolean().optional(),
  email: z.boolean().optional(),
});
const hasChannel = (v: {
  inApp?: boolean | undefined;
  email?: boolean | undefined;
}) => v.inApp !== undefined || v.email !== undefined;
const channelError = { error: "Expected at least one channel" };
const emailChannelSupported = (v: {
  kind: string;
  email?: boolean | undefined;
}) => v.email === undefined || hasEmailChannel(v.kind);
const emailChannelError = {
  error: "Email is not available for this notification kind",
};

/** At least one channel is required so a toggle never writes an empty row. */
export const kindPreferenceSchema = kindChannelsSchema
  .extend({ organizationId: organizationIdSchema })
  .refine(hasChannel, channelError)
  .refine(emailChannelSupported, emailChannelError);

/** API body: at least one channel, encoded as a union for JSON Schema/SDK. */
export const kindPreferenceWriteSchema = z
  .union([
    z.strictObject({
      kind: notificationKindSchema,
      inApp: z.boolean(),
      email: z.boolean().optional(),
    }),
    z.strictObject({ kind: notificationKindSchema, email: z.boolean() }),
  ])
  .refine(emailChannelSupported, emailChannelError);

const bulkCategories = z.array(notificationFilterSchema).max(7).optional();
const idsBulkBody = z.strictObject({
  ids: z.array(z.string().min(1)).min(1).max(100),
  categories: bulkCategories,
});
const allBulkBody = z.strictObject({
  all: z.literal(true),
  categories: bulkCategories,
});

/** v1 bulk body: concrete ids or all=true; `all` stays in the caller's scope. */
export const notificationBulkSchema = z.union([idsBulkBody, allBulkBody]);
export const notificationIdsOnlySchema = idsBulkBody;
