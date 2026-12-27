"use server";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { actionRoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import { moveRoomItems } from "@/features/datarooms/server/transfer/moveRoomItems";
import { publicErrorMessage } from "@/lib/api/errors";

import { checkBulkLimit } from "./_bulk";

interface MoveDrItemsOptions {
  documentIds: string[];
  folderIds: string[];
  targetFolderId: string | null;
  dataRoomId: string;
  organizationId: string;
}

export const moveDrItemsToFolder = withActionAuthAndOrg<
  MoveDrItemsOptions,
  void
>(
  async (context, params): Promise<ActionOutcome<void>> => {
    const limitError = checkBulkLimit(params.documentIds, params.folderIds);
    if (limitError) return limitError;

    try {
      const result = await moveRoomItems({
        dataRoomId: params.dataRoomId,
        organizationId: params.organizationId,
        documentIds: params.documentIds,
        folderIds: params.folderIds,
        targetFolderId: params.targetFolderId,
        user: context.user,
        actor: actionRoomActor(context),
      });
      if (!result.ok) return { success: false, error: result.error };
      return { success: true, data: undefined };
    } catch (error) {
      console.error("Error moving dataroom items:", error);
      return {
        success: false,
        error: publicErrorMessage(error, "Failed to move items", "room:move"),
      };
    }
  },
  { minRole: "member" },
);
