"use server";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isCapError } from "@/features/billing/server/assertPlanLimit";
import { importTagsCore } from "@/features/tags/server/tagCrud";
import { fromZodError } from "@/lib/api/errors";
import { userActor } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";

import { importTagsSchema, type TagsImportOptions } from "./tagShared";

export interface ImportedTagResult {
  id: string;
  name: string;
  color: string | null;
  createdAt: string;
}

export interface ImportTagsResult {
  created: ImportedTagResult[];
  createdCount: number;
  skipped: string[];
  skippedCount: number;
}

export const importTags = withActionAuthAndOrg<
  TagsImportOptions,
  ImportTagsResult
>(
  async (
    context: OrgActionContext,
    params: TagsImportOptions,
  ): Promise<ActionOutcome<ImportTagsResult>> => {
    const parsed = importTagsSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    const organizationId = context.organization.id;
    let result: Awaited<ReturnType<typeof importTagsCore>>;
    try {
      result = await importTagsCore(organizationId, parsed.data.tags);
    } catch (error) {
      if (isCapError(error)) {
        return { success: false, error: error.message };
      }
      throw error;
    }

    if (!result.ok) {
      return {
        success: false,
        error:
          result.error === "conflict"
            ? "One or more tags already exist"
            : "Failed to import tags",
      };
    }

    const created: ImportedTagResult[] = result.data.created.map((tag) => ({
      id: tag.id,
      name: tag.name,
      color: tag.color,
      createdAt: tag.createdAt.toISOString(),
    }));

    if (created.length > 0) {
      await emitAudit(
        created.map((tag) => ({
          organizationId,
          action: "TAG_CREATED" as const,
          actor: userActor(context.user),
          targets: [
            { type: "tag" as const, id: tag.id, metadata: { name: tag.name } },
          ],
        })),
        "tags-imported",
      );
    }

    return {
      success: true,
      data: {
        created,
        createdCount: created.length,
        skipped: result.data.skipped,
        skippedCount: result.data.skipped.length,
      },
    };
  },
  { minRole: "admin" },
);
