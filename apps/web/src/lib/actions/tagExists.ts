import "server-only";

import { z } from "zod";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { findMissingTags } from "@/features/tags/server/findMissingTags";

const schema = z.object({
  tagIds: z.array(z.string().min(1)).max(500),
  organizationId: z.string().min(1),
});

export type ExistingTagIdsOptions = z.infer<typeof schema>;

/** Authoritative existence check for selected tag ids (the catalog may lag). */
export const getExistingTagIds = withActionAuthAndOrg<
  ExistingTagIdsOptions,
  { tagIds: string[] }
>(
  async (
    context: OrgActionContext,
    params: ExistingTagIdsOptions,
  ): Promise<ActionOutcome<{ tagIds: string[] }>> => {
    const validated = schema.parse(params);
    const missing = new Set(
      await findMissingTags(context.organization.id, validated.tagIds),
    );
    return {
      success: true,
      data: { tagIds: validated.tagIds.filter((id) => !missing.has(id)) },
    };
  },
);
