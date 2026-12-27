import "server-only";

import { db, eq } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { isCapError } from "@/features/billing/server/assertPlanLimit";
import { addFoldersWithContents } from "@/features/datarooms/server/ordering/addFolders";
import { createDataroomCore } from "@/features/datarooms/server/rooms/dataroomCrud";
import {
  normalizePurposeInput,
  validatePurpose,
} from "@/features/datarooms/shared/rooms/validatePurpose";
import { fromZodError } from "@/lib/api/errors";
import {
  auditDocsAdded,
  auditFoldersCreated,
  auditRoomCreated,
} from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import {
  createRoomSchema,
  type RoomCreateOptions,
  type RoomFromFolderOptions,
} from "./roomShared";

export const createRoom = withActionAuthAndOrg<
  RoomCreateOptions,
  {
    id: string;
    name: string;
  }
>(
  async (
    context: OrgActionContext,
    params: RoomCreateOptions,
  ): Promise<
    ActionOutcome<{
      id: string;
      name: string;
    }>
  > => {
    const { name, organizationId, purposeType, customPurpose } = params;
    const validationResult = createRoomSchema.safeParse({
      name,
      organizationId,
      purposeType,
      customPurpose,
    });
    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }
    const translate = await serverMsgTranslator();
    const purposeError = validatePurpose(
      undefined,
      purposeType ?? null,
      customPurpose ?? null,
    );
    if (purposeError) {
      return { success: false, error: translate(purposeError) };
    }
    const { purposeType: normalizedType, customPurpose: normalizedCustom } =
      normalizePurposeInput(purposeType ?? null, customPurpose ?? null);
    const finalOrganizationId = context.organization.id;
    // Cap + name-claim run atomically inside createDataroomCore.
    let result: Awaited<ReturnType<typeof createDataroomCore>>;
    try {
      result = await createDataroomCore({
        organizationId: finalOrganizationId,
        ownerId: context.user.id,
        name: validationResult.data.name,
        purposeType: normalizedType,
        customPurpose: normalizedCustom,
        userId: context.user.id,
      });
    } catch (error) {
      if (isCapError(error)) return { success: false, error: error.message };
      throw error;
    }
    if (!result.ok) {
      if (result.error === "conflict") {
        return {
          success: false,
          error: "A data room with this name already exists",
        };
      }
      return {
        success: false,
        error: "Failed to create data room",
      };
    }
    const dataroom = result.data.dataRoom;
    enqueueWebhooks(finalOrganizationId, result.data.dispatch);
    auditRoomCreated({
      organizationId: finalOrganizationId,
      dataRoomId: dataroom.id,
      user: context.user,
      dataroom: { id: dataroom.id, name: dataroom.name },
    });
    return {
      success: true,
      data: {
        id: dataroom.id,
        name: dataroom.name,
      },
    };
  },
  { minRole: "member" },
);

export const createRoomFromFolder = withActionAuthAndOrg<
  RoomFromFolderOptions,
  {
    dataroomId: string;
    dataroomName: string;
    foldersAdded: number;
    documentsAdded: number;
  }
>(
  async (
    context: OrgActionContext,
    params: RoomFromFolderOptions,
  ): Promise<
    ActionOutcome<{
      dataroomId: string;
      dataroomName: string;
      foldersAdded: number;
      documentsAdded: number;
    }>
  > => {
    const { folderId, dataroomName, space = "library" } = params;
    const isPersonal = space === "personal";
    const finalOrganizationId = context.organization.id;
    if (!dataroomName.trim()) {
      return {
        success: false,
        error: "Dataroom name is required",
      };
    }
    if (dataroomName.trim().length > 255) {
      return {
        success: false,
        error: "Dataroom name is too long",
      };
    }
    const folderRow = await db.query.node.findFirst({
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, folderId),
            eq(t.organizationId, finalOrganizationId),
            eq(t.spaceType, isPersonal ? "PERSONAL" : "LIBRARY"),
            ...(isPersonal ? [eq(t.ownerId, context.user.id)] : []),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
      columns: { id: true },
    });
    if (!folderRow) {
      return {
        success: false,
        error: "Folder not found or you don't have permission to access it",
      };
    }
    // Cap + name-claim + insert atomic in the core; folder seeding runs in
    // the same tx via onCreated, so a seeding failure rolls back the room.
    let result: Awaited<ReturnType<typeof createDataroomCore>>;
    let counts: Awaited<ReturnType<typeof addFoldersWithContents>> | undefined;
    try {
      result = await createDataroomCore({
        organizationId: finalOrganizationId,
        ownerId: context.user.id,
        name: dataroomName,
        userId: context.user.id,
        onCreated: async (tx, room) => {
          counts = await addFoldersWithContents({
            organizationId: finalOrganizationId,
            dataRoomId: room.id,
            folderIds: [folderId],
            ownerId: context.user.id,
            actorScope: contentScopeForRole(context.role),
            targetFolderId: null,
            sourceSpace: isPersonal ? "personal" : "library",
            client: tx,
          });
        },
      });
    } catch (error) {
      if (isCapError(error)) return { success: false, error: error.message };
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Failed to add folder to dataroom",
      };
    }
    if (!result.ok) {
      return {
        success: false,
        error:
          result.error === "conflict"
            ? "A data room with this name already exists"
            : "Failed to create data room",
      };
    }
    const dataroom = result.data.dataRoom;
    enqueueWebhooks(finalOrganizationId, result.data.dispatch);
    auditRoomCreated({
      organizationId: finalOrganizationId,
      dataRoomId: dataroom.id,
      user: context.user,
      dataroom: { id: dataroom.id, name: dataroom.name },
    });
    if (counts) {
      auditFoldersCreated({
        organizationId: finalOrganizationId,
        dataRoomId: dataroom.id,
        user: context.user,
        folders: counts.auditCreatedFolders,
      });
      auditDocsAdded({
        organizationId: finalOrganizationId,
        dataRoomId: dataroom.id,
        user: context.user,
        documents: counts.auditAddedDocuments,
      });
    }
    return {
      success: true,
      data: {
        dataroomId: dataroom.id,
        dataroomName: dataroom.name,
        foldersAdded: counts?.foldersAdded ?? 0,
        documentsAdded: counts?.documentsAdded ?? 0,
      },
    };
  },
  { minRole: "member" },
);
