"use server";

import { msg } from "@lingui/core/macro";
import { z } from "zod";

import { db } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import {
  assertPersonalSpace,
  isCapError,
} from "@/features/billing/server/assertPlanLimit";
import { dataroomWritableError } from "@/features/datarooms/server/rooms/orgAccess";
import {
  createDataroomFolderCore,
  type DataroomFolderError,
} from "@/features/folders/server/dataroomFolderCrud";
import {
  createFolderCore,
  type FolderError,
} from "@/features/folders/server/folderCrud";
import { createFolderPathsInContext } from "@/features/folders/server/paths/createFolderPaths";
import { resolveCreateFolderContext } from "@/features/folders/server/paths/resolveCreateFolderCtx";
import { syncNewContentLinkPerms } from "@/features/sharing/server/permissions/syncNewLinkPerms";
import { ApiError, fromZodError, publicErrorMessage } from "@/lib/api/errors";
import { auditFoldersCreated } from "@/lib/audit/dataroomAdminAudit";
import type { ContentFilter } from "@/lib/constants";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { folderNameSchema } from "@/lib/validation/folderValidation";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  folderCreateTargetError,
  folderSectionTargetError,
  gatePersonalFolderCreate,
} from "./folderCreateGuards";

interface FolderCreateOptions {
  organizationId: string;
  name: string;
  parentFolderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  dataRoomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  tagId?: string | undefined;
  intoSectionId?: string | null | undefined;
}

interface FoldersBulkOptions {
  organizationId: string;
  names: string[];
  parentFolderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
  dataRoomId?: string | null | undefined;
  space?: "library" | "personal" | undefined;
  tagId?: string | undefined;
  intoSectionId?: string | null | undefined;
}

const bulkFolderNamesSchema = z.array(folderNameSchema).max(1000);

const folderCreateErrorMessages = {
  parentNotFound: msg`Parent folder not found`,
  invalidPlacement: msg`That section is not an active sibling in this folder`,
  tooManySimilar: msg`Too many folders with similar names`,
  limitExceeded: msg`Folder limit reached. Upgrade to create more.`,
  reserveFailed: msg`Could not reserve a unique folder path. Try a different name or retry.`,
  createFailed: msg`Failed to create folder`,
} as const;

async function folderCreateErrorMessage(
  error: FolderError | DataroomFolderError,
): Promise<string> {
  const translate = await serverMsgTranslator();
  switch (error) {
    case "parent_not_found":
      return translate(folderCreateErrorMessages.parentNotFound);
    case "invalid_placement":
      return translate(folderCreateErrorMessages.invalidPlacement);
    case "too_many_similar":
      return translate(folderCreateErrorMessages.tooManySimilar);
    case "limit_exceeded":
      return translate(folderCreateErrorMessages.limitExceeded);
    case "reserve_failed":
      return translate(folderCreateErrorMessages.reserveFailed);
    case "conflict":
    case "failed":
    case "move_into_self":
    case "move_into_subfolder":
    case "not_found":
    default:
      return translate(folderCreateErrorMessages.createFailed);
  }
}

export const createFolder = withActionAuthAndOrg<
  FolderCreateOptions,
  {
    id: string;
    name: string;
    parentId: string | null;
  }
>(
  async (
    context: OrgActionContext,
    params: FolderCreateOptions,
  ): Promise<
    ActionOutcome<{
      id: string;
      name: string;
      parentId: string | null;
    }>
  > => {
    const {
      name,
      parentFolderId = null,
      activeFilter = "organization",
      dataRoomId = null,
      space = "library",
      tagId,
      intoSectionId,
    } = params;

    const validationResult = folderNameSchema.safeParse(name);
    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
        code: "validation_error",
      };
    }

    const folderName = validationResult.data;

    const targetError = folderCreateTargetError({ context, dataRoomId });
    if (targetError) return { success: false, error: targetError };

    if (space === "personal") {
      const personalGate = await gatePersonalFolderCreate({
        context,
        activeFilter,
        dataRoomId,
        intoSectionId,
        tagId,
      });
      if (!personalGate.ok) {
        return { success: false, error: personalGate.error };
      }
      const { organizationId, finalTagId } = personalGate;
      try {
        await assertPersonalSpace(organizationId);
        const result = await db.transaction((tx) =>
          createFolderPathsInContext(
            tx,
            { kind: "personal", organizationId, ownerId: context.user.id },
            {
              paths: [folderName],
              ownerId: context.user.id,
              reuseExisting: false,
              strict: true,
              tagIds: finalTagId ? [finalTagId] : undefined,
              baseParentId: parentFolderId,
            },
          ),
        );
        const folder = [...result.foldersByPath.values()][0];
        if (!folder) {
          return { success: false, error: "Failed to create folder" };
        }
        return {
          success: true,
          data: {
            id: folder.id,
            name: folder.name,
            parentId: folder.parentId,
          },
        };
      } catch (error) {
        return {
          success: false,
          error: publicErrorMessage(
            error,
            "Failed to create folder",
            "folder:create",
          ),
          code: isCapError(error) ? "exceeded_limit" : "bad_request",
        };
      }
    }

    const sectionError = folderSectionTargetError({
      dataRoomId,
      intoSectionId,
    });
    if (sectionError) return { success: false, error: sectionError };

    const resolved = await resolveCreateFolderContext(context, {
      parentFolderId,
      activeFilter,
      dataRoomId,
      tagId,
    });
    if (!resolved.ok) {
      return { success: false, error: resolved.error };
    }

    const {
      organization,
      parentId,
      parentName,
      finalTagId: resolvedTagId,
      folderRowListDbStatus,
    } = resolved.ctx;

    const folderResult = dataRoomId
      ? await createDataroomFolderCore({
          dataRoomId,
          organizationId: organization.id,
          ownerId: context.user.id,
          userId: context.user.id,
          name: folderName,
          parentId,
          tags: resolvedTagId ? [resolvedTagId] : undefined,
          status: folderRowListDbStatus,
          dedupe: "auto-rename",
          intoSectionId,
        })
      : await createFolderCore({
          organizationId: organization.id,
          ownerId: context.user.id,
          userId: context.user.id,
          name: folderName,
          parentId,
          status: folderRowListDbStatus,
          tags: resolvedTagId ? [resolvedTagId] : undefined,
          dedupe: "auto-rename",
          intoSectionId,
        });

    if (!folderResult.ok) {
      return {
        success: false,
        error: await folderCreateErrorMessage(folderResult.error),
        code:
          folderResult.error === "conflict"
            ? "conflict"
            : folderResult.error === "parent_not_found"
              ? "not_found"
              : "bad_request",
      };
    }

    const createdFolder = folderResult.data.folder;

    enqueueWebhooks(organization.id, folderResult.data.dispatch);

    if (dataRoomId) {
      auditFoldersCreated({
        organizationId: organization.id,
        dataRoomId,
        user: context.user,
        folders: [
          {
            id: createdFolder.id,
            name: createdFolder.name,
            parentFolderName: parentName,
          },
        ],
      });
    }

    return {
      success: true,
      data: {
        id: createdFolder.id,
        name: createdFolder.name,
        parentId: createdFolder.parentId,
      },
    };
  },
  { minRole: "member", personalExempt: true },
);

export const createFoldersBulk = withActionAuthAndOrg<
  FoldersBulkOptions,
  {
    created: Array<{
      id: string;
      name: string;
      parentId: string | null;
    }>;
    failed: Array<{ name: string; error: string }>;
  }
>(
  async (
    context: OrgActionContext,
    params: FoldersBulkOptions,
  ): Promise<
    ActionOutcome<{
      created: Array<{
        id: string;
        name: string;
        parentId: string | null;
      }>;
      failed: Array<{ name: string; error: string }>;
    }>
  > => {
    const {
      names: rawNames,
      parentFolderId = null,
      activeFilter = "organization",
      dataRoomId = null,
      space = "library",
      tagId,
      intoSectionId,
    } = params;
    const namesResult = bulkFolderNamesSchema.safeParse(rawNames);
    if (!namesResult.success) {
      const zodErrorResponse = fromZodError(namesResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
        code: "validation_error",
      };
    }
    const names = namesResult.data;
    const finalTagId = tagId?.trim() || undefined;

    const targetError = folderCreateTargetError({ context, dataRoomId });
    if (targetError) return { success: false, error: targetError };
    const sectionError = folderSectionTargetError({
      dataRoomId,
      intoSectionId,
    });
    if (sectionError) return { success: false, error: sectionError };

    const validNames = names.filter(
      (name) => typeof name === "string" && name.trim() !== "",
    );

    if (validNames.length === 0) {
      return {
        success: false,
        error: "At least one folder name is required",
      };
    }

    const parsedPairs: { label: string; parsed: string }[] = [];
    const failed: Array<{ name: string; error: string }> = [];

    for (const raw of validNames) {
      const label = typeof raw === "string" ? raw.trim() : "";
      const vr = folderNameSchema.safeParse(label);
      if (!vr.success) {
        const zodErrorResponse = fromZodError(vr.error);
        failed.push({
          name: label,
          error: zodErrorResponse.error.message,
        });
      } else {
        parsedPairs.push({ label, parsed: vr.data });
      }
    }

    const parsedNames = parsedPairs.map((parsedPair) => parsedPair.parsed);

    if (parsedNames.length === 0) {
      return {
        success: true,
        data: { created: [], failed },
      };
    }

    if (space === "personal") {
      const personalGate = await gatePersonalFolderCreate({
        context,
        activeFilter,
        dataRoomId,
        intoSectionId,
        tagId,
      });
      if (!personalGate.ok) {
        return { success: false, error: personalGate.error };
      }
      const { organizationId } = personalGate;
      try {
        await assertPersonalSpace(organizationId);
        const result = await db.transaction((tx) =>
          createFolderPathsInContext(
            tx,
            { kind: "personal", organizationId, ownerId: context.user.id },
            {
              paths: parsedNames,
              ownerId: context.user.id,
              reuseExisting: false,
              tagIds: finalTagId ? [finalTagId] : undefined,
              baseParentId: parentFolderId,
            },
          ),
        );
        for (const failure of result.failed) {
          failed.push({ name: failure.path, error: failure.error });
        }
        return {
          success: true,
          data: { created: result.created, failed },
        };
      } catch (error) {
        return {
          success: false,
          error: publicErrorMessage(
            error,
            "Failed to create folder",
            "folder:create",
          ),
          code: isCapError(error) ? "exceeded_limit" : "bad_request",
        };
      }
    }

    const resolved = await resolveCreateFolderContext(context, {
      parentFolderId,
      activeFilter,
      dataRoomId,
      tagId,
    });
    if (!resolved.ok) {
      return { success: false, error: resolved.error };
    }

    const {
      organization,
      parentId,
      parentName,
      finalTagId: resolvedTagId,
      folderRowListDbStatus,
    } = resolved.ctx;

    // The shared batched creator holds a race-safe advisory lock and claims the
    // library cap against the exact insert set (no second count here).
    let result: Awaited<ReturnType<typeof createFolderPathsInContext>>;
    try {
      result = await db.transaction(async (tx) => {
        if (dataRoomId) {
          const roomError = await dataroomWritableError(
            dataRoomId,
            organization.id,
            {
              userId: context.user.id,
              scope: contentScopeForRole(context.role),
            },
          );
          if (roomError) {
            throw new ApiError({ code: "forbidden", message: roomError });
          }
        }
        const created = await createFolderPathsInContext(
          tx,
          dataRoomId
            ? { kind: "room", dataRoomId, organizationId: organization.id }
            : {
                kind: "library",
                organizationId: organization.id,
              },
          {
            paths: parsedNames,
            ownerId: context.user.id,
            tagIds: resolvedTagId ? [resolvedTagId] : undefined,
            status: folderRowListDbStatus,
            // so an existing name gets a short-id suffix like the single-folder dialog.
            reuseExisting: false,
            baseParentId: parentId ?? null,
            intoSectionId,
          },
        );
        if (dataRoomId) {
          await syncNewContentLinkPerms({
            client: tx,
            dataRoomId,
            folders: created.created.map((c) => ({
              roomFolderId: c.id,
              parentRoomFolderId: c.parentId,
            })),
          });
        }
        return created;
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === "forbidden") {
        return { success: false, error: error.message };
      }
      if (isCapError(error)) return { success: false, error: error.message };
      throw error;
    }

    for (const failure of result.failed) {
      failed.push({ name: failure.path, error: failure.error });
    }

    if (dataRoomId && result.created.length > 0) {
      auditFoldersCreated({
        organizationId: organization.id,
        dataRoomId,
        user: context.user,
        folders: result.created.map((folder) => ({
          id: folder.id,
          name: folder.name,
          parentFolderName: parentName,
        })),
      });
    }

    return {
      success: true,
      data: {
        created: result.created,
        failed,
      },
    };
  },
  { minRole: "member", personalExempt: true },
);
