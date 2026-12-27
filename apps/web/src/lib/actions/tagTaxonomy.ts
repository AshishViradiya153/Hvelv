import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isCapError } from "@/features/billing/server/assertPlanLimit";
import {
  createTagCore,
  deleteTagCore,
  updateTagCore,
} from "@/features/tags/server/tagCrud";
import { userActor } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";

import {
  createTagSchema,
  deleteTagSchema,
  updateTagSchema,
  type TagCreateOptions,
  type TagDeleteOptions,
  type TagUpdateOptions,
} from "./tagShared";

export const createTag = withActionAuthAndOrg<
  TagCreateOptions,
  { id: string; name: string; color?: string | null | undefined }
>(
  async (
    context: OrgActionContext,
    params: TagCreateOptions,
  ): Promise<
    ActionOutcome<{
      id: string;
      name: string;
      color?: string | null | undefined;
    }>
  > => {
    const validated = createTagSchema.parse(params);
    const organizationId = context.organization.id;

    // Cap + name-claim run atomically inside createTagCore.
    let result: Awaited<ReturnType<typeof createTagCore>>;
    try {
      result = await createTagCore(organizationId, {
        name: validated.name,
        color: validated.color,
      });
    } catch (error) {
      if (isCapError(error)) return { success: false, error: error.message };
      throw error;
    }

    if (!result.ok) {
      if (result.error === "conflict") {
        return {
          success: false,
          error: "Tag with this name already exists",
        };
      }
      return {
        success: false,
        error: "Failed to create tag",
      };
    }

    await emitAudit(
      {
        organizationId,
        action: "TAG_CREATED",
        actor: userActor(context.user),
        targets: [
          {
            type: "tag",
            id: result.data.tag.id,
            metadata: { name: result.data.tag.name },
          },
        ],
      },
      "tag-created",
    );
    return {
      success: true,
      data: {
        id: result.data.tag.id,
        name: result.data.tag.name,
        color: result.data.tag.color,
      },
    };
  },
  { minRole: "admin" },
);

export const deleteTag = withActionAuthAndOrg<TagDeleteOptions, void>(
  async (
    context: OrgActionContext,
    params: TagDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    const validated = deleteTagSchema.parse(params);

    const organizationId = context.organization.id;

    const result = await deleteTagCore(organizationId, validated.tagId);

    if (!result.ok) {
      return {
        success: false,
        error: "Tag not found",
      };
    }

    await emitAudit(
      {
        organizationId,
        action: "TAG_DELETED",
        actor: userActor(context.user),
        targets: [{ type: "tag", id: validated.tagId }],
      },
      "tag-deleted",
    );
    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);

export const updateTag = withActionAuthAndOrg<
  TagUpdateOptions,
  { id: string; name: string; color?: string | null | undefined }
>(
  async (
    context: OrgActionContext,
    params: TagUpdateOptions,
  ): Promise<
    ActionOutcome<{
      id: string;
      name: string;
      color?: string | null | undefined;
    }>
  > => {
    const validated = updateTagSchema.parse(params);
    const organizationId = context.organization.id;

    const result = await updateTagCore(organizationId, {
      tagId: validated.tagId,
      name: validated.name,
      color: validated.color,
    });

    if (!result.ok) {
      return {
        success: false,
        error:
          result.error === "conflict"
            ? "Tag with this name already exists"
            : result.error === "bad_request"
              ? "Invalid tag name or color"
              : "Tag not found",
      };
    }

    await emitAudit(
      {
        organizationId,
        action: "TAG_UPDATED",
        actor: userActor(context.user),
        targets: [
          {
            type: "tag",
            id: result.data.tag.id,
            metadata: { name: result.data.tag.name },
          },
        ],
      },
      "tag-updated",
    );
    return {
      success: true,
      data: {
        id: result.data.tag.id,
        name: result.data.tag.name,
        color: result.data.tag.color,
      },
    };
  },
  { minRole: "admin" },
);
