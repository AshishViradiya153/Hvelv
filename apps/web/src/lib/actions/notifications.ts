"use server";

import { z } from "zod";

import { db } from "@hvelv/db";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { EMAIL_KINDS } from "@/features/notifications/emailKinds";
import {
  kindPreferenceSchema,
  markReadSchema,
  notificationFilterSchema,
  threadKeySchema,
} from "@/features/notifications/schemas/values";
import {
  setAllEmailForKinds,
  setKindPreference,
} from "@/features/notifications/server/preferences";
import {
  deleteAll,
  deleteNotifications as deleteNotificationRows,
  markAllRead,
  markAllSeen,
  markRead,
  markThreadRead,
  markThreadUnread,
  markUnread,
} from "@/features/notifications/server/queries/read";

function scope(context: OrgActionContext) {
  return {
    organizationId: context.organization.id,
    userId: context.user.id,
  };
}

export async function markNotificationsRead(params: {
  organizationId: string;
  ids: string[];
}): Promise<ActionOutcome<{ marked: number }>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = markReadSchema.parse(params);
    const { organizationId, userId } = scope(context);
    const marked = await markRead(db, { organizationId, userId }, input.ids);
    return { success: true as const, data: { marked } };
  })(params);
}

export async function markNotificationThreadRead(params: {
  organizationId: string;
  subscriptionKey: string;
}): Promise<ActionOutcome<void>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = threadKeySchema.parse(params);
    const { organizationId, userId } = scope(context);
    await markThreadRead(db, { organizationId, userId }, input.subscriptionKey);
    return { success: true as const, data: undefined };
  })(params);
}

const bulkScopeSchema = z.object({
  organizationId: organizationIdSchema,
  categories: z.array(notificationFilterSchema).max(7).optional(),
});

export async function markAllNotificationsRead(params: {
  organizationId: string;
  categories?: string[] | undefined;
}): Promise<ActionOutcome<{ marked: number }>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = bulkScopeSchema.parse(params);
    const { organizationId, userId } = scope(context);
    const marked = await markAllRead(db, {
      organizationId,
      userId,
      categories: input.categories,
    });
    return { success: true as const, data: { marked } };
  })(params);
}

export async function markThreadAsUnread(params: {
  organizationId: string;
  subscriptionKey: string;
}): Promise<ActionOutcome<{ marked: number }>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = threadKeySchema.parse(params);
    const { organizationId, userId } = scope(context);
    const marked = await markThreadUnread(
      db,
      { organizationId, userId },
      input.subscriptionKey,
    );
    return { success: true as const, data: { marked } };
  })(params);
}

export async function markNotificationsUnread(params: {
  organizationId: string;
  ids: string[];
}): Promise<ActionOutcome<{ marked: number }>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = markReadSchema.parse(params);
    const { organizationId, userId } = scope(context);
    const marked = await markUnread(db, { organizationId, userId }, input.ids);
    return { success: true as const, data: { marked } };
  })(params);
}

export async function markAllNotificationsSeen(params: {
  organizationId: string;
  categories?: string[] | undefined;
}): Promise<ActionOutcome<{ seen: number }>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = bulkScopeSchema.parse(params);
    const { organizationId, userId } = scope(context);
    const seen = await markAllSeen(db, {
      organizationId,
      userId,
      categories: input.categories,
    });
    return { success: true as const, data: { seen } };
  })(params);
}

export async function deleteNotifications(params: {
  organizationId: string;
  ids: string[];
}): Promise<ActionOutcome<{ deleted: number }>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = markReadSchema.parse(params);
    const { organizationId, userId } = scope(context);
    const deleted = await deleteNotificationRows(
      db,
      { organizationId, userId },
      input.ids,
    );
    return { success: true as const, data: { deleted } };
  })(params);
}

export async function deleteAllNotifications(params: {
  organizationId: string;
  categories?: string[] | undefined;
}): Promise<ActionOutcome<{ deleted: number }>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = bulkScopeSchema.parse(params);
    const { organizationId, userId } = scope(context);
    const deleted = await deleteAll(db, {
      organizationId,
      userId,
      categories: input.categories,
    });
    return { success: true as const, data: { deleted } };
  })(params);
}

export async function setNotificationPreference(params: {
  organizationId: string;
  kind: string;
  inApp?: boolean | undefined;
  email?: boolean | undefined;
}): Promise<ActionOutcome<void>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = kindPreferenceSchema.parse(params);
    const { organizationId, userId } = scope(context);
    await setKindPreference(db, {
      organizationId,
      userId,
      kind: input.kind,
      ...(input.inApp !== undefined ? { inApp: input.inApp } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
    });
    return { success: true as const, data: undefined };
  })(params);
}

const allEmailPreferenceSchema = z.object({
  organizationId: organizationIdSchema,
  enabled: z.boolean(),
});

/** One switch for every kind that has a real email channel. */
export async function setAllEmailNotifications(params: {
  organizationId: string;
  enabled: boolean;
}): Promise<ActionOutcome<void>> {
  return withActionAuthAndOrg(async (context: OrgActionContext) => {
    const input = allEmailPreferenceSchema.parse(params);
    const { organizationId, userId } = scope(context);
    await db.transaction(async (tx) => {
      await setAllEmailForKinds(tx, {
        organizationId,
        userId,
        kinds: EMAIL_KINDS,
        enabled: input.enabled,
      });
    });
    return { success: true as const, data: undefined };
  })(params);
}
