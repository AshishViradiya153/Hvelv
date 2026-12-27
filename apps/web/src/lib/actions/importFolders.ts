"use server";

import { z } from "zod";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { createFolderStructureAction } from "@/features/folders/server/paths/createFolderStructure";
import {
  folderNodeSchema,
  IMPORT_LIMITS,
} from "@/features/folders/shared/paths/folderStructure";
import { fromZodError } from "@/lib/api/errors";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

function importFoldersSchema(translate: MsgTr) {
  return z.object({
    organizationId: organizationIdSchema,
    structure: folderNodeSchema(translate),
    parentFolderId: z.string().nullable().optional(),
    activeFilter: z
      .enum(["organization", "deleted"])
      .optional()
      .default("organization"),
    dataRoomId: dataroomIdSchema.nullable().optional(),
    tagId: z.string().optional(),
    intoSectionId: z.string().nullable().optional(),
    space: z.enum(["library", "personal"]).optional(),
    idempotencyKey: z.string().optional(),
  });
}

type ImportFoldersOptions = z.infer<ReturnType<typeof importFoldersSchema>>;

export const importFolders = withActionAuthAndOrg<
  ImportFoldersOptions,
  { createdCount: number; createdSectionCount: number; rootFolderIds: string[] }
>(
  async (
    context: OrgActionContext,
    params: ImportFoldersOptions,
  ): Promise<
    ActionOutcome<{
      createdCount: number;
      createdSectionCount: number;
      rootFolderIds: string[];
    }>
  > => {
    const parsed = importFoldersSchema(await serverMsgTranslator()).safeParse(
      params,
    );
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return { success: false, error: zodErrorResponse.error.message };
    }

    return createFolderStructureAction(context, {
      structure: parsed.data.structure,
      limits: IMPORT_LIMITS,
      parentFolderId: parsed.data.parentFolderId ?? null,
      activeFilter: parsed.data.activeFilter,
      dataRoomId: parsed.data.dataRoomId ?? null,
      tagId: parsed.data.tagId,
      intoSectionId: parsed.data.intoSectionId ?? null,
      space: parsed.data.space,
      failureMessage: "Failed to import folder structure",
    });
  },
  // Personal-space imports are exempt like personal folder creation; the
  // handler still enforces personal ownership downstream.
  { minRole: "admin", personalExempt: true },
);
