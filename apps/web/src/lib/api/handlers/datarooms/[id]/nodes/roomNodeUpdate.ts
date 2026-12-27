import { moveNode, renameNode } from "@/features/content/server/nodes/service";
import { syncDocName } from "@/features/content/server/nodes/syncName";
import { getParentFolderNames } from "@/features/datarooms/server/queries/roomTasks";
import { lockWritableRoomTx } from "@/features/datarooms/server/rooms/roomLocks";
import { moveDataroomFolderCore } from "@/features/folders/server/dataroomFolderCrud";
import {
  auditDocRenamed,
  auditDocsMoved,
  auditFolderRenamed,
  auditFoldersMoved,
  auditSectionRenamed,
  auditSectionsMoved,
} from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";
import { updateFolderSchema } from "@hvelv/shared/api/schemas/v1-writes";

import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import {
  bodyHasParentId,
  pickParentIdFromBody,
  resolveRootishParentId,
} from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { withPreservedExt } from "@/lib/utils/file/fileNameParts";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import {
  buildNodeDispatch,
  buildObjectDispatch,
  buildObjectDispatchBatch,
} from "@/lib/webhooks/objectDispatch";

import {
  assertRoomWritable,
  auditActor,
  loadRoomNode,
  mapServiceError,
  paramId,
  patchNodeSchema,
  resolveBearerRoomNode,
  type RoomNodeArgs,
  type RoomNodeOptions,
} from "./roomNodeShared";

async function updateRoomNodeResourceCore(
  request: NextRequest,
  context: RoomNodeArgs,
  params: RoomNodeOptions,
) {
  assertRoomWritable(context);
  const dataRoomId = paramId(params, "id");
  const nodeId = paramId(params, "nodeId");
  const row = await loadRoomNode(nodeId, dataRoomId, context.organizationId);
  if (!row || row.status !== "active") {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }

  const body = await readJsonBody(request);

  if (row.nodeType === "FOLDER") {
    const data = updateFolderSchema.parse(body);
    let dispatch: Dispatch | null = null;
    const result = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, context.organizationId);
      const coreResult = await moveDataroomFolderCore(tx, {
        dataRoomId,
        organizationId: context.organizationId,
        folderId: nodeId,
        ...(() => {
          if (!(bodyHasParentId(body) || data.parent_id !== undefined))
            return {};
          const fromBody = pickParentIdFromBody(body);
          return {
            newParentId: resolveRootishParentId(
              fromBody !== undefined ? fromBody : data.parent_id,
            ),
          };
        })(),
        ...(data.name !== undefined ? { newName: data.name } : {}),
        dedupe: "reject",
        userId: context.userId,
      });
      // A rename conflict surfaces after the move already ran in this tx:
      // throwing here rolls the move back instead of committing it silently.
      if (!coreResult.ok && coreResult.error === "conflict") {
        throw new ApiError({
          code: "conflict",
          message: "A folder with this name already exists in this location",
        });
      }
      if (coreResult.ok && coreResult.data.folderSubject) {
        const [built] = await buildObjectDispatchBatch({
          tx,
          organizationId: context.organizationId,
          object: "folder",
          action: "updated",
          subjects: [coreResult.data.folderSubject],
          userId: context.userId,
          updatedFields: coreResult.data.updatedFields,
        });
        dispatch = built ?? null;
      }
      return coreResult;
    });
    if (!result.ok) {
      switch (result.error) {
        case "not_found":
        case "parent_not_found":
          throw new ApiError({
            code: "not_found",
            message: "Folder not found",
          });
        case "move_into_self":
          throw new ApiError({
            code: "bad_request",
            message: "A folder cannot be moved into itself",
          });
        case "move_into_subfolder":
          throw new ApiError({
            code: "bad_request",
            message: "A folder cannot be moved into one of its subfolders",
          });
        case "conflict":
          throw new ApiError({
            code: "conflict",
            message: "A folder with this name already exists in this location",
          });
        case "failed":
        case "invalid_placement":
        case "reserve_failed":
        case "too_many_similar":
        default:
          throw new ApiError({
            code: "internal_server_error",
            message: "Failed to update folder",
          });
      }
    }
    const { folder: updated } = result.data;
    enqueueWebhooks(context.organizationId, dispatch);
    if (data.name !== undefined && updated.name !== row.name) {
      auditFolderRenamed({
        organizationId: context.organizationId,
        dataRoomId,
        user: auditActor(context),
        folder: { id: updated.id, name: updated.name },
        previousName: row.name,
      });
    }
    if (
      (bodyHasParentId(body) || data.parent_id !== undefined) &&
      updated.parentId !== row.parentId
    ) {
      const folderNames = await getParentFolderNames(dataRoomId, [
        row.parentId,
        updated.parentId,
      ]);
      auditFoldersMoved({
        organizationId: context.organizationId,
        dataRoomId,
        user: auditActor(context),
        folders: [
          {
            id: updated.id,
            name: updated.name,
            previousParentFolderName: row.parentId
              ? (folderNames.get(row.parentId) ?? null)
              : null,
            targetParentFolderName: updated.parentId
              ? (folderNames.get(updated.parentId) ?? null)
              : null,
          },
        ],
      });
    }
    return {
      id: updated.id,
      name: updated.name,
      parent_id: updated.parentId,
      dataroom_id: updated.dataRoomId,
      node_type: "FOLDER",
    };
  }

  if (row.nodeType === "SECTION") {
    const data = patchNodeSchema.parse(body);
    const wantsMove =
      bodyHasParentId(body) ||
      data.parent_id !== undefined ||
      data.parentId !== undefined;
    const wantsRename = data.name !== undefined;
    if (!wantsMove && !wantsRename) {
      throw new ApiError({
        code: "bad_request",
        message: "No fields to update",
      });
    }
    const fromBodyParent = wantsMove ? pickParentIdFromBody(body) : undefined;
    const newParentId = wantsMove
      ? resolveRootishParentId(
          fromBodyParent !== undefined
            ? fromBodyParent
            : (data.parent_id ?? data.parentId),
        )
      : undefined;
    try {
      await db.transaction(async (tx) => {
        await lockWritableRoomTx(tx, dataRoomId, context.organizationId);
        if (wantsMove && (newParentId ?? null) !== (row.parentId ?? null)) {
          await moveNode(tx, {
            nodeId,
            parentId: newParentId ?? null,
            nameMode: "reject",
          });
        }
        if (data.name !== undefined) {
          await renameNode(tx, {
            nodeId,
            name: data.name,
            overridden: false,
          });
        }
      });
    } catch (error) {
      mapServiceError(error);
    }
    const updated = await loadRoomNode(
      nodeId,
      dataRoomId,
      context.organizationId,
    );
    if (!updated) {
      throw new ApiError({ code: "not_found", message: "Node not found" });
    }
    if (wantsRename && updated.name !== row.name) {
      auditSectionRenamed({
        organizationId: context.organizationId,
        dataRoomId,
        user: auditActor(context),
        section: { id: updated.id, name: updated.name },
        previousName: row.name,
      });
    }
    if (wantsMove && updated.parentId !== row.parentId) {
      const sectionParentNames = await getParentFolderNames(dataRoomId, [
        row.parentId,
        updated.parentId,
      ]);
      auditSectionsMoved({
        organizationId: context.organizationId,
        dataRoomId,
        user: auditActor(context),
        sections: [
          {
            id: updated.id,
            name: updated.name,
            previousParentFolderName: row.parentId
              ? (sectionParentNames.get(row.parentId) ?? null)
              : null,
            targetParentFolderName: updated.parentId
              ? (sectionParentNames.get(updated.parentId) ?? null)
              : null,
          },
        ],
      });
    }
    return {
      id: updated.id,
      name: updated.name,
      parent_id: updated.parentId,
      dataroom_id: dataRoomId,
      node_type: "SECTION",
    };
  }

  if (!row.documentId) {
    throw new ApiError({
      code: "bad_request",
      message: "Unsupported node type",
    });
  }

  const data = patchNodeSchema.parse(body);
  const wantsMove =
    bodyHasParentId(body) ||
    data.parent_id !== undefined ||
    data.parentId !== undefined;
  const docRow = await db.query.document.findFirst({
    columns: { id: true, name: true },
    where: {
      id: row.documentId,
      organizationId: context.organizationId,
      status: "active",
    },
  });
  if (!docRow) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }

  const fromBodyParent = wantsMove ? pickParentIdFromBody(body) : undefined;
  const newParentId = wantsMove
    ? resolveRootishParentId(
        fromBodyParent !== undefined
          ? fromBodyParent
          : (data.parent_id ?? data.parentId),
      )
    : undefined;
  const finalName =
    data.name !== undefined
      ? withPreservedExt(docRow.name, data.name)
      : undefined;

  let roomDocDispatch: Dispatch | null = null;
  let docMoved = false;
  const readDocMoved = (): boolean => docMoved;
  try {
    await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, context.organizationId);
      const moved =
        wantsMove && (newParentId ?? null) !== (row.parentId ?? null);
      docMoved = moved;
      if (moved) {
        await moveNode(tx, {
          nodeId,
          parentId: newParentId ?? null,
          nameMode: "reject",
        });
      }
      const appliedName = await syncDocName(tx, {
        nodeId,
        documentId: docRow.id,
        documentName: docRow.name,
        organizationId: context.organizationId,
        finalName,
      });
      if (appliedName && appliedName !== docRow.name) {
        roomDocDispatch = await buildObjectDispatch({
          tx,
          organizationId: context.organizationId,
          object: "document",
          action: "updated",
          subject: { kind: "document", id: docRow.id, name: appliedName },
          userId: context.userId,
          updatedFields: ["name"],
        });
      } else if (moved) {
        // Move-only updates dispatch too (parity with the library door).
        roomDocDispatch = await buildNodeDispatch(tx, {
          organizationId: context.organizationId,
          nodeId,
          action: "updated",
          userId: context.userId,
        });
      }
    });
  } catch (error) {
    mapServiceError(error);
  }

  enqueueWebhooks(context.organizationId, roomDocDispatch);

  if (readDocMoved()) {
    const docParentNames = await getParentFolderNames(dataRoomId, [
      row.parentId,
      newParentId ?? null,
    ]);
    auditDocsMoved({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      documents: [
        {
          id: docRow.id,
          name: finalName ?? docRow.name,
          previousFolderName: row.parentId
            ? (docParentNames.get(row.parentId) ?? null)
            : null,
          targetFolderName:
            (newParentId ?? null)
              ? (docParentNames.get(newParentId as string) ?? null)
              : null,
        },
      ],
    });
  }
  if (finalName !== undefined && finalName !== docRow.name) {
    auditDocRenamed({
      organizationId: context.organizationId,
      dataRoomId,
      user: auditActor(context),
      document: { id: docRow.id, name: finalName },
      previousName: docRow.name,
    });
  }

  const updated = await loadRoomNode(
    nodeId,
    dataRoomId,
    context.organizationId,
  );
  if (!updated) {
    throw new ApiError({ code: "not_found", message: "Node not found" });
  }
  return {
    id: updated.id,
    name: updated.name,
    parent_id: updated.parentId,
    dataroom_id: dataRoomId,
    node_type: "DOCUMENT",
    document_id: updated.documentId,
  };
}

export async function updateRoomNodeResourceV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const { dataroomId, args } = await resolveBearerRoomNode(context, params);
  return NextResponse.json({
    data: await updateRoomNodeResourceCore(request, args, {
      id: dataroomId,
      nodeId: routeParam(params, "nodeId"),
    }),
  });
}
