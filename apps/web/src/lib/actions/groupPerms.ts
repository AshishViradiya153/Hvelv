"use server";

import { z } from "zod";

import {
  documentIdSchema,
  folderIdSchema,
  organizationIdSchema,
} from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { updateGroupNodePermissions } from "@/features/sharing/server/groups/groups.service";
import { publicErrorMessage } from "@/lib/api/errors";

const updateGroupPermsSchema = z.object({
  organizationId: organizationIdSchema,
  groupId: z.string().min(1, "Group ID is required"),
  permissions: z
    .array(
      z.object({
        documentId: documentIdSchema.optional(),
        folderId: folderIdSchema.optional(),
        canView: z.boolean(),
        canDownload: z.boolean(),
      }),
    )
    .max(1000),
});
interface GroupPermsUpdateOptions {
  organizationId: string;
  groupId: string;
  permissions: Array<{
    documentId?: string | undefined;
    folderId?: string | undefined;
    canView: boolean;
    canDownload: boolean;
  }>;
}

/** Thin transport wrapper: all logic (links:permissions gate, writable
 *  room, locks, diff/write, audit) lives in the shared groups service,
 *  also used by the v1 REST handler. */
export const updateGroupPermissions = withActionAuthAndOrg<
  GroupPermsUpdateOptions,
  {
    updated: number;
  }
>(
  async (
    context: OrgActionContext,
    params: GroupPermsUpdateOptions,
  ): Promise<
    ActionOutcome<{
      updated: number;
    }>
  > => {
    const validated = updateGroupPermsSchema.parse(params);
    try {
      const result = await updateGroupNodePermissions(
        {
          organizationId: context.organization.id,
          userId: context.user.id,
          role: context.organizationMember.role,
          scope: contentScopeForRole(context.role),
          dataroomIds: null,
          linkIds: null,
        },
        validated.groupId,
        validated.permissions,
      );
      return { success: true, data: { updated: result.updated } };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(error, "Update failed", "group:perms"),
      };
    }
  },
  { minRole: "admin" },
);
