import "server-only";

import { z } from "zod";

import {
  kindPreferenceWriteSchema,
  notificationBulkSchema,
  notificationIdsOnlySchema,
} from "@/features/notifications/schemas/values";
import { dataEnvelope, type RouteEntry } from "@/lib/api/openapi/schemas";
import {
  notificationPreferencesResponseSchema,
  notificationsListQuerySchema,
  notificationsListResponseSchema,
} from "@/lib/api/openapi/schemasC";

/** Notification feed, counts, preferences and bulk write operations. */
export const notificationRoutes: RouteEntry[] = [
  {
    method: "get",
    path: "/notifications",
    operationId: "listNotifications",
    description:
      "The calling user's notification feed. Forward-only keyset cursor via `cursorCreatedAt`/`cursorId`/`cursorSig`.",
    bearer: true,
    query: notificationsListQuerySchema,
    responses: {
      "200": {
        description: "Notifications",
        schema: notificationsListResponseSchema,
      },
    },
  },
  {
    method: "get",
    path: "/notifications/unread-count",
    operationId: "getUnreadNotificationCount",
    description: "Unread notification count for the calling user.",
    bearer: true,
    responses: {
      "200": {
        description: "Unread and unseen counts",
        schema: dataEnvelope(
          z.object({ unread: z.number().int(), unseen: z.number().int() }),
        ),
      },
    },
  },
  {
    method: "get",
    path: "/notifications/preferences",
    operationId: "getNotificationPreferences",
    description: "The calling user's notification channel preferences.",
    bearer: true,
    responses: {
      "200": {
        description: "Notification preferences",
        schema: notificationPreferencesResponseSchema,
      },
    },
  },
  {
    method: "patch",
    path: "/notifications/preferences",
    operationId: "updateNotificationPreference",
    description:
      "Set in-app/email channels for one notification kind (at least one channel).",
    bearer: true,
    body: kindPreferenceWriteSchema,
    responses: {
      "200": {
        description: "Saved",
        schema: dataEnvelope(z.object({ ok: z.literal(true) })),
      },
    },
  },
  {
    method: "post",
    path: "/notifications/read",
    operationId: "markNotificationsRead",
    description:
      "Mark notifications read by ids, or all (optionally by category).",
    bearer: true,
    body: notificationBulkSchema,
    responses: {
      "200": {
        description: "Marked",
        schema: dataEnvelope(z.object({ marked: z.number().int() })),
      },
    },
  },
  {
    method: "post",
    path: "/notifications/unread",
    operationId: "markNotificationsUnread",
    description: "Mark specific notifications unread.",
    bearer: true,
    body: notificationIdsOnlySchema,
    responses: {
      "200": {
        description: "Marked",
        schema: dataEnvelope(z.object({ marked: z.number().int() })),
      },
    },
  },
  {
    method: "post",
    path: "/notifications/seen",
    operationId: "markNotificationsSeen",
    description:
      "Mark notifications seen by ids, or all (optionally by category).",
    bearer: true,
    body: notificationBulkSchema,
    responses: {
      "200": {
        description: "Seen",
        schema: dataEnvelope(z.object({ seen: z.number().int() })),
      },
    },
  },
  {
    method: "post",
    path: "/notifications/delete",
    operationId: "deleteNotifications",
    description:
      "Delete notifications by ids, or all (optionally by category).",
    bearer: true,
    body: notificationBulkSchema,
    responses: {
      "200": {
        description: "Deleted",
        schema: dataEnvelope(z.object({ deleted: z.number().int() })),
      },
    },
  },
];
