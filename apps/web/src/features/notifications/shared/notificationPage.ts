import { z } from "zod";

import {
  notificationCursorSchema,
  notificationKindSchema,
  type NotificationCursor,
} from "@/features/notifications/schemas/values";
import type { NotificationKind } from "@/features/notifications/shared/kinds";

/** Wire row for feed notifications (dates are ISO strings over JSON). */
export interface NotificationWireRow {
  id: string;
  kind: NotificationKind;
  body: string | null;
  deepLink: string | null;
  subscriptionKey: string | null;
  count: number;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationsPageWire {
  rows: NotificationWireRow[];
  nextCursor: NotificationCursor | null;
}

export const notificationWireRowSchema = z.looseObject({
  id: z.string(),
  kind: notificationKindSchema,
  body: z.string().nullable(),
  deepLink: z.string().nullable(),
  subscriptionKey: z.string().nullable(),
  count: z.number().int().nonnegative(),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

export const notificationsPageSchema = z.looseObject({
  rows: z.array(notificationWireRowSchema),
  nextCursor: z.nullable(notificationCursorSchema),
});

export const notificationsPageResponseSchema = z
  .looseObject({ data: notificationsPageSchema })
  .transform((v) => v.data);
