import "server-only";

import { waitUntil } from "@vercel/functions";

import { db, eq } from "@hvelv/db";
import { dataRoom } from "@hvelv/db/schema";

import { roomHasAgreementAcceptances } from "@/features/agreements/server/agreementGuard";
import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isAdmin } from "@/features/auth/shared/roles";
import { purgeOrphanRoomDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import {
  actionRoomActor,
  dataroomOrgAccessError,
} from "@/features/datarooms/server/rooms/orgAccess";
import { bumpDocumentLinkCounts } from "@/features/documents/server/service/documentCounters";
import { revalidateOrgLinkData } from "@/features/links/server/status/cacheTags";
import { notifyRoomArchived } from "@/features/notifications/server/emitters/org/rooms";
import { emit } from "@/features/notifications/server/emitters/run";
import { ApiError, fromZodError, publicErrorMessage } from "@/lib/api/errors";
import {
  auditRoomArchived,
  auditRoomDeleted,
  auditRoomUnarchived,
} from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildObjectDispatch } from "@/lib/webhooks/objectDispatch";

import {
  archiveSchema,
  type ArchiveOptions,
  type RoomDeleteOptions,
} from "./roomShared";

export const deleteRoom = withActionAuthAndOrg<RoomDeleteOptions, void>(
  async (
    context: OrgActionContext,
    params: RoomDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    const { dataRoomId } = params;
    const finalOrganizationId = context.organization.id;
    const accessError = await dataroomOrgAccessError(
      dataRoomId,
      finalOrganizationId,
      actionRoomActor(context),
    );
    if (accessError) {
      return { success: false, error: accessError };
    }
    // Permanent delete is admin-only, mirroring the archive gate below:
    // dataroom manage alone must not let ordinary members destroy rooms.
    if (!isAdmin(context.role)) {
      return {
        success: false,
        error: "Only organization admins can delete data rooms.",
      };
    }
    const dataroomRow = await db.query.dataRoom.findFirst({
      where: { id: dataRoomId, organizationId: finalOrganizationId },
      columns: { id: true, name: true },
    });
    if (!dataroomRow) {
      return {
        success: false,
        error: "Data room not found or access denied",
      };
    }
    // Views (and their agreement acceptances) cascade with the room: refuse
    // while retained compliance records exist in this room's views.
    if (await roomHasAgreementAcceptances(db, dataRoomId)) {
      return {
        success: false,
        error:
          "Cannot delete a data room with agreement acceptance history. These records must be retained.",
      };
    }
    // Room delete cascades junctions. Library-visible docs remain in the org library.
    let dispatch: Awaited<ReturnType<typeof buildObjectDispatch>>;
    let roomDocumentIds: string[];
    try {
      ({ dispatch, roomDocumentIds } = await db.transaction(async (tx) => {
        // Lock the room first (mirrors the archive path below): acceptance
        // recording and doc placement serialize behind this lock, so the
        // in-tx recheck + snapshot cannot miss concurrent writes.
        const [lockedRoom] = await tx
          .select({ id: dataRoom.id })
          .from(dataRoom)
          .where(
            andAll(
              eq(dataRoom.id, dataRoomId),
              eq(dataRoom.organizationId, finalOrganizationId),
            ),
          )
          .for("update");
        if (!lockedRoom) {
          throw new ApiError({
            code: "conflict",
            message: "Data room state changed. Please retry.",
          });
        }
        if (await roomHasAgreementAcceptances(tx, dataRoomId)) {
          throw new ApiError({
            code: "conflict",
            message:
              "Cannot delete a data room with agreement acceptance history. These records must be retained.",
          });
        }
        const roomDocumentLinks = await tx.query.node.findMany({
          where: {
            dataRoomId,
            spaceType: "DATAROOM",
            nodeType: "DOCUMENT",
          },
          columns: { documentId: true },
        });
        const txRoomDocumentIds = [
          ...new Set(
            roomDocumentLinks
              .map((row) => row.documentId)
              .filter((id): id is string => Boolean(id)),
          ),
        ];
        // Counter parity: cascade-deleting the room's links must decrement
        // their documents (incl. attached agreements) or counts drift forever.
        const roomLinks = await tx.query.Link.findMany({
          columns: {
            documentId: true,
            agreementDocumentId: true,
            isArchived: true,
          },
          where: { dataRoomId },
        });
        const linkDeltas = new Map<string, number>();
        for (const link of roomLinks) {
          if (link.isArchived) continue;
          if (link.documentId) {
            linkDeltas.set(
              link.documentId,
              (linkDeltas.get(link.documentId) ?? 0) - 1,
            );
          }
          if (
            link.agreementDocumentId &&
            link.agreementDocumentId !== link.documentId
          ) {
            linkDeltas.set(
              link.agreementDocumentId,
              (linkDeltas.get(link.agreementDocumentId) ?? 0) - 1,
            );
          }
        }
        await tx
          .delete(dataRoom)
          .where(
            andAll(
              eq(dataRoom.id, dataRoomId),
              eq(dataRoom.organizationId, finalOrganizationId),
            ),
          );
        await bumpDocumentLinkCounts(tx, linkDeltas, finalOrganizationId);
        const builtDispatch = await buildObjectDispatch({
          tx,
          organizationId: finalOrganizationId,
          object: "dataroom",
          action: "deleted",
          subject: {
            kind: "dataroom",
            id: dataroomRow.id,
            name: dataroomRow.name,
          },
          userId: context.user.id,
        });
        return { dispatch: builtDispatch, roomDocumentIds: txRoomDocumentIds };
      }));
    } catch (error) {
      if (error instanceof ApiError) {
        return { success: false, error: error.message };
      }
      throw error;
    }
    // Room delete cascades junctions and node rows. Library-visible docs
    // remain in the org library; only the room's orphans are purged here.
    const { purgedIds } = await purgeOrphanRoomDocs({
      organizationId: finalOrganizationId,
      dataRoomId,
      documentIds: roomDocumentIds,
    });
    // Viewer payloads for the room's links must not outlive the room.
    revalidateOrgLinkData(finalOrganizationId);
    enqueueWebhooks(finalOrganizationId, dispatch);
    auditRoomDeleted({
      organizationId: finalOrganizationId,
      dataRoomId,
      user: context.user,
      dataroom: { id: dataroomRow.id, name: dataroomRow.name },
      metadata: { documentPlacementCount: purgedIds.length },
    });
    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);

async function runArchive(
  context: OrgActionContext,
  params: ArchiveOptions,
): Promise<ActionOutcome<void>> {
  const { dataRoomId, organizationId, isArchived } = params;
  const validationResult = archiveSchema.safeParse({
    dataRoomId,
    organizationId,
    isArchived,
  });
  if (!validationResult.success) {
    const zodErrorResponse = fromZodError(validationResult.error);
    return {
      success: false,
      error: zodErrorResponse.error.message,
    };
  }
  const finalOrganizationId = context.organization.id;
  const accessError = await dataroomOrgAccessError(
    dataRoomId,
    finalOrganizationId,
    actionRoomActor(context),
  );
  if (accessError) {
    return { success: false, error: accessError };
  }
  // Archive is admin-only (mirrors the REST core gate): dataroom manage
  // alone must not let ordinary members archive shared live rooms.
  if (!isAdmin(context.role)) {
    return {
      success: false,
      error: "Only organization admins can archive or unarchive data rooms.",
    };
  }
  const dataroomRow = await db.query.dataRoom.findFirst({
    where: { id: dataRoomId, organizationId: finalOrganizationId },
    columns: {
      id: true,
      name: true,
      isArchived: true,
    },
  });
  if (!dataroomRow) {
    return {
      success: false,
      error: "Data room not found or access denied",
    };
  }
  if (dataroomRow.isArchived === isArchived) {
    return { success: true, data: undefined };
  }
  try {
    const dispatch = await db.transaction(async (tx) => {
      // Row lock first (matches updateDataroomCore lock order), then cap.
      const [lockedRoom] = await tx
        .select({ isArchived: dataRoom.isArchived })
        .from(dataRoom)
        .where(
          andAll(
            eq(dataRoom.id, dataRoomId),
            eq(dataRoom.organizationId, finalOrganizationId),
          ),
        )
        .for("update");
      if (!lockedRoom || lockedRoom.isArchived !== dataroomRow.isArchived) {
        throw new ApiError({
          code: "conflict",
          message: "Data room state changed. Please retry.",
        });
      }
      if (!isArchived) {
        // Un-archiving puts the room back in the metered pool: it claims
        // the cap again.
        const { claimCapTx } =
          await import("@/features/billing/server/assertPlanLimit");
        await claimCapTx(tx, finalOrganizationId, "datarooms");
      }
      await tx
        .update(dataRoom)
        .set({ isArchived, updatedAt: new Date() })
        .where(
          andAll(
            eq(dataRoom.id, dataRoomId),
            eq(dataRoom.organizationId, finalOrganizationId),
          ),
        );
      return buildObjectDispatch({
        tx,
        organizationId: finalOrganizationId,
        object: "dataroom",
        action: isArchived ? "archived" : "unarchived",
        subject: {
          kind: "dataroom",
          id: dataroomRow.id,
          name: dataroomRow.name,
        },
        userId: context.user.id,
        updatedFields: ["isArchived"],
      });
    });
    enqueueWebhooks(finalOrganizationId, dispatch);
    if (isArchived) {
      auditRoomArchived({
        organizationId: finalOrganizationId,
        dataRoomId: dataroomRow.id,
        user: context.user,
        dataroom: { id: dataroomRow.id, name: dataroomRow.name },
      });
    } else {
      auditRoomUnarchived({
        organizationId: finalOrganizationId,
        dataRoomId: dataroomRow.id,
        user: context.user,
        dataroom: { id: dataroomRow.id, name: dataroomRow.name },
      });
    }
    waitUntil(
      emit("room:archived", () =>
        notifyRoomArchived({
          organizationId: finalOrganizationId,
          dataRoomId: dataroomRow.id,
          archived: isArchived,
          actorUserId: context.user.id,
        }),
      ),
    );
    revalidateOrgLinkData(finalOrganizationId);
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Failed to archive/unarchive dataroom:", error);
    return {
      success: false,
      error: publicErrorMessage(
        error,
        "Failed to archive data room",
        "room:archive",
      ),
    };
  }
}

export const archiveRoom = withActionAuthAndOrg<ArchiveOptions, void>(
  runArchive,
  { minRole: "admin" },
);

export const unarchiveRoom = withActionAuthAndOrg<
  Pick<ArchiveOptions, "dataRoomId" | "organizationId">,
  void
>(
  async (context, params) =>
    runArchive(context, {
      ...params,
      isArchived: false,
    }),
  { minRole: "admin" },
);
