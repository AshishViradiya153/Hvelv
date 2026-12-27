"use client";

import type { z } from "zod";

import type {
  NotificationsPageWire,
  NotificationWireRow,
} from "@/features/notifications/shared/notificationPage";

import {
  notificationFilterSchema,
  type NotificationCursor,
} from "../schemas/values";

export { type NotificationCursor };
export type NotificationItemCategory = z.infer<typeof notificationFilterSchema>;

export function categoryKeyOf(
  categories?: readonly NotificationItemCategory[] | null,
): string {
  return (categories ?? []).join(",");
}

export function threadKeyOf(row: Notification): string | null {
  return row.subscriptionKey ?? null;
}

export type Notification = NotificationWireRow;

export type NotificationsPage = NotificationsPageWire;
