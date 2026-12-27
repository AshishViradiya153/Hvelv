"use server";

import { z } from "zod";

import { db } from "@hvelv/db";
import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { uniqAccessItems } from "@hvelv/shared/lib/accessList";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isAdmin } from "@/features/auth/shared/roles";
import { isEmailMatched } from "@/features/auth/shared/utils/authUtils";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  actionRoomActor,
  dataroomVisibleToActor,
} from "@/features/datarooms/server/rooms/orgAccess";
import {
  archiveGroupCore,
  createGroupCore,
  deleteGroupCore,
  unarchiveGroupCore,
  updateGroupCore,
} from "@/features/sharing/server/groups/groupCrud";
import { auditGroup, GROUP_ACT } from "@/lib/audit/dataroomAdminAudit";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

/** Group cores check room existence only; dashboard actions must also prove the actor can see the room. */
async function groupRoomVisible(
  context: OrgActionContext,
  groupId: string,
): Promise<boolean> {
  const group = await db.query.ViewerGroup.findFirst({
    columns: { dataRoomId: true },
    where: { id: groupId, organizationId: context.organization.id },
  });
  if (!group) return false;
  if (!group.dataRoomId) return true;
  return dataroomVisibleToActor(
    group.dataRoomId,
    context.organization.id,
    actionRoomActor(context),
  );
}

async function roomVisible(
  context: OrgActionContext,
  dataRoomId: string | undefined,
): Promise<boolean> {
  if (!dataRoomId) return true;
  return dataroomVisibleToActor(
    dataRoomId,
    context.organization.id,
    actionRoomActor(context),
  );
}

const createGroupSchema = z.object({
  organizationId: organizationIdSchema,
  name: nameField(),
  description: z.string().max(500, "Description is too long").optional(),
  allowForEveryone: z.boolean(),
  enableAllowList: z.boolean(),
  allowList: z.array(z.string()).max(1000).optional(),
  dataRoomId: dataroomIdSchema.optional(),
});

interface GroupCreateOptions {
  organizationId: string;
  name: string;
  description?: string | undefined;
  allowForEveryone?: boolean | undefined;
  enableAllowList?: boolean | undefined;
  allowList?: string[] | undefined;
  dataRoomId?: string | undefined;
}

export const createGroup = withActionAuthAndOrg<
  GroupCreateOptions,
  { id: string; name: string }
>(
  async (
    context: OrgActionContext,
    params: GroupCreateOptions,
  ): Promise<ActionOutcome<{ id: string; name: string }>> => {
    const validated = createGroupSchema.parse(params);

    // Public/allow-listed creation is a sharing act (service enforces the
    // same on REST/v1; actions reach the core directly, so assert here).
    if (
      (validated.allowForEveryone || (validated.allowList?.length ?? 0) > 0) &&
      !isAdmin(context.role)
    ) {
      return {
        success: false,
        error:
          "Creating a public or allow-listed group requires the per-file sharing permission",
      };
    }
    if (
      validated.allowList?.some((entry) =>
        isEmailMatched(context.user.email, entry),
      )
    ) {
      return {
        success: false,
        error: "You cannot add yourself to a viewer group",
      };
    }

    const organizationId = context.organization.id;

    if (!(await featureAllowed(organizationId, "dataroomGroups"))) {
      return {
        success: false,
        error:
          "Dataroom groups require Business+ or higher. Upgrade to create groups.",
      };
    }

    if (!(await roomVisible(context, validated.dataRoomId))) {
      return {
        success: false,
        error: "Data room not found or access denied",
      };
    }

    const result = await createGroupCore(organizationId, {
      name: validated.name,
      description: validated.description,
      allowForEveryone: validated.allowForEveryone,
      enableAllowList: validated.enableAllowList,
      allowList: validated.allowList
        ? uniqAccessItems(validated.allowList)
        : undefined,
      dataRoomId: validated.dataRoomId,
    });

    if (!result.ok) {
      if (result.error === "conflict") {
        return {
          success: false,
          error: "A group with this name already exists",
        };
      }
      if (result.error === "not_found") {
        return {
          success: false,
          error: "Data room not found or access denied",
        };
      }
      return { success: false, error: "Failed to create group" };
    }

    const { group, dispatch } = result.data;
    enqueueWebhooks(organizationId, dispatch);

    if (group.dataRoomId) {
      auditGroup(
        organizationId,
        context.user,
        { id: group.id, name: group.name, dataRoomId: group.dataRoomId },
        GROUP_ACT.created,
      );
    }

    return {
      success: true,
      data: {
        id: group.id,
        name: group.name,
      },
    };
  },
  { minRole: "admin" },
);

const updateGroupSchema = z.object({
  organizationId: organizationIdSchema,
  groupId: z.string().min(1, "Group ID is required"),
  name: nameField().optional(),
  description: z.string().max(500, "Description is too long").optional(),
  allowForEveryone: z.boolean().optional(),
  /** Full replacement allow-list when provided (removals included). */
  allowList: z.array(z.string().trim().min(1).max(255)).max(500).optional(),
});

interface GroupUpdateOptions {
  organizationId: string;
  groupId: string;
  name?: string | undefined;
  description?: string | undefined;
  allowForEveryone?: boolean | undefined;
  allowList?: string[] | undefined;
}

export const updateGroup = withActionAuthAndOrg<
  GroupUpdateOptions,
  { id: string; name: string }
>(
  async (
    context: OrgActionContext,
    params: GroupUpdateOptions,
  ): Promise<ActionOutcome<{ id: string; name: string }>> => {
    const validated = updateGroupSchema.parse(params);

    if (
      (validated.allowForEveryone !== undefined ||
        validated.allowList !== undefined) &&
      !isAdmin(context.role)
    ) {
      return {
        success: false,
        error:
          "Changing group admission requires the per-file sharing permission",
      };
    }
    const organizationId = context.organization.id;

    if (!(await groupRoomVisible(context, validated.groupId))) {
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    if (validated.allowList !== undefined) {
      // Only newly added entries: re-saving an existing list is not an
      // admission grant attempt.
      const stored = await db.query.ViewerGroup.findFirst({
        columns: { allowList: true },
        where: { id: validated.groupId, organizationId },
      });
      const current = new Set(
        (stored?.allowList ?? []).map((entry) => entry.trim().toLowerCase()),
      );
      const added = validated.allowList.filter(
        (entry) => !current.has(entry.trim().toLowerCase()),
      );
      if (added.some((entry) => isEmailMatched(context.user.email, entry))) {
        return {
          success: false,
          error: "You cannot add yourself to a viewer group",
        };
      }
    }

    const result = await updateGroupCore(organizationId, {
      groupId: validated.groupId,
      name: validated.name,
      description: validated.description,
      allowForEveryone: validated.allowForEveryone,
      ...(validated.allowList !== undefined
        ? { allowList: uniqAccessItems(validated.allowList) }
        : {}),
    });

    if (!result.ok) {
      if (result.error === "conflict") {
        return {
          success: false,
          error: "A group with this name already exists",
        };
      }
      if (result.error === "archived") {
        return {
          success: false,
          error: "Archived groups cannot be edited. Unarchive it first.",
        };
      }
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }

    const { group, auditChanged, dispatch } = result.data;
    enqueueWebhooks(organizationId, dispatch);

    if (auditChanged && group.dataRoomId) {
      auditGroup(
        organizationId,
        context.user,
        { id: group.id, name: group.name, dataRoomId: group.dataRoomId },
        GROUP_ACT.updated,
      );
    }

    return {
      success: true,
      data: {
        id: group.id,
        name: group.name,
      },
    };
  },
  { minRole: "admin" },
);

const groupIdSchema = z.object({
  organizationId: organizationIdSchema,
  groupId: z.string().min(1, "Group ID is required"),
});

interface GroupIdOptions {
  organizationId: string;
  groupId: string;
}

export const archiveGroup = withActionAuthAndOrg<GroupIdOptions, void>(
  async (
    context: OrgActionContext,
    params: GroupIdOptions,
  ): Promise<ActionOutcome<void>> => {
    const validated = groupIdSchema.parse(params);
    const organizationId = context.organization.id;
    if (!(await groupRoomVisible(context, validated.groupId))) {
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    const result = await archiveGroupCore(organizationId, validated.groupId, {
      userId: context.user.id,
    });
    if (!result.ok) {
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    const { group, dispatch } = result.data;
    enqueueWebhooks(organizationId, dispatch);
    if (result.data.changed && group.dataRoomId) {
      auditGroup(
        organizationId,
        context.user,
        { id: group.id, name: group.name, dataRoomId: group.dataRoomId },
        GROUP_ACT.archived,
      );
    }
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);

export const unarchiveGroup = withActionAuthAndOrg<GroupIdOptions, void>(
  async (
    context: OrgActionContext,
    params: GroupIdOptions,
  ): Promise<ActionOutcome<void>> => {
    const validated = groupIdSchema.parse(params);
    const organizationId = context.organization.id;
    if (!(await groupRoomVisible(context, validated.groupId))) {
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    const result = await unarchiveGroupCore(organizationId, validated.groupId, {
      userId: context.user.id,
    });
    if (!result.ok) {
      if (result.error === "conflict") {
        return {
          success: false,
          error:
            "An active group with this name already exists. Rename the active group before restoring this one.",
        };
      }
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    const { group, dispatch } = result.data;
    enqueueWebhooks(organizationId, dispatch);
    if (result.data.changed && group.dataRoomId) {
      auditGroup(
        organizationId,
        context.user,
        { id: group.id, name: group.name, dataRoomId: group.dataRoomId },
        GROUP_ACT.unarchived,
      );
    }
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);

export const deleteGroup = withActionAuthAndOrg<GroupIdOptions, void>(
  async (
    context: OrgActionContext,
    params: GroupIdOptions,
  ): Promise<ActionOutcome<void>> => {
    const validated = groupIdSchema.parse(params);
    const organizationId = context.organization.id;
    if (!(await groupRoomVisible(context, validated.groupId))) {
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    const result = await deleteGroupCore(organizationId, validated.groupId, {
      userId: context.user.id,
    });
    if (!result.ok) {
      if (result.error === "not_archived") {
        return {
          success: false,
          error: "Archive the group before deleting it permanently.",
        };
      }
      return {
        success: false,
        error: "Group not found or access denied",
      };
    }
    const { group, dispatch } = result.data;
    enqueueWebhooks(organizationId, dispatch);
    if (group.dataRoomId) {
      auditGroup(
        organizationId,
        context.user,
        { id: group.id, name: group.name, dataRoomId: group.dataRoomId },
        GROUP_ACT.deleted,
      );
    }
    return { success: true, data: undefined };
  },
  { minRole: "admin" },
);
