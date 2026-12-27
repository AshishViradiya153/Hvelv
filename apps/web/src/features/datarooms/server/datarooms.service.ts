import { isAdmin } from "@/features/auth";

import "server-only";

import { and, db, eq, inArray, sql } from "@hvelv/db";
import { node } from "@hvelv/db/schema";
import {
  optionalPageQuery,
  type PageQueryInput,
} from "@hvelv/shared/api/pagination";

import {
  assertNotLinkScoped,
  dataroomAllowed,
  type ApiActor,
} from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import { getRooms } from "@/features/content/server";
import {
  createDataroomCore,
  updateDataroomCore,
  type DataroomPatch,
} from "@/features/datarooms/server/rooms/dataroomCrud";
import {
  normalizePurposeInput,
  validatePurpose,
} from "@/features/datarooms/shared/rooms/validatePurpose.ts";
import type { CursorPosition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import {
  auditRoomArchived,
  auditRoomCreated,
  auditRoomRenamed,
  auditRoomUnarchived,
  auditRoomUpdated,
  roomSettingsDiff,
} from "@/lib/audit/dataroomAdminAudit";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

/** Dashboard: `page`/`perPage` (with a total). v1: `take` rows after `after`. */
export type ListDataroomsFilters = PageQueryInput & {
  isArchived?: boolean | undefined;
  tagIds?: string[] | undefined;
  take?: number | undefined;
  after?: CursorPosition | undefined;
  before?: CursorPosition | undefined;
  order?: "asc" | "desc" | undefined;
};

export interface Dataroom {
  id: string;
  name: string;
  description: string | null;
  isArchived: boolean;
  enableQA: boolean;
  roomOnlyUploads: boolean;
  purposeType: string | null;
  customPurpose: string | null;
  documentCount: number;
  folderCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateDataroomInput = {
  name: string;
  description?: string | null | undefined;
  purposeType?: string | null | undefined;
  customPurpose?: string | null | undefined;
};

export type UpdateDataroomInput = {
  name?: string | undefined;
  description?: string | null | undefined;
  isArchived?: boolean | undefined;
  enableQA?: boolean | undefined;
  roomOnlyUploads?: boolean | undefined;
  purposeType?: string | null | undefined;
  customPurpose?: string | null | undefined;
};

function mapCrudError(error: string): never {
  switch (error) {
    case "conflict":
      throw new ApiError({
        code: "conflict",
        message: "A dataroom with this name already exists",
      });
    case "archived":
      throw new ApiError({
        code: "conflict",
        message: "Dataroom is archived and cannot be modified",
      });
    case "forbidden":
      throw new ApiError({
        code: "forbidden",
        message: "Not allowed for this dataroom",
      });
    case "not_found":
      throw new ApiError({ code: "not_found", message: "Dataroom not found" });
    default:
      throw new ApiError({
        code: "internal_server_error",
        message: "Dataroom operation failed",
      });
  }
}

async function roomCounts(dataroomId: string) {
  const [row] = await db
    .select({
      documentCount:
        sql<number>`count(*) filter (where ${node.nodeType} = 'DOCUMENT')`.mapWith(
          Number,
        ),
      folderCount:
        sql<number>`count(*) filter (where ${node.nodeType} = 'FOLDER')`.mapWith(
          Number,
        ),
    })
    .from(node)
    .where(
      and(
        eq(node.dataRoomId, dataroomId),
        eq(node.spaceType, "DATAROOM"),
        eq(node.status, "active"),
        inArray(node.nodeType, ["DOCUMENT", "FOLDER"]),
      ),
    );
  return {
    documentCount: row?.documentCount ?? 0,
    folderCount: row?.folderCount ?? 0,
  };
}

function toDataroom(
  room: {
    id: string;
    name: string;
    description: string | null;
    isArchived: boolean;
    enableQA: boolean;
    roomOnlyUploads: boolean;
    purposeType: string | null;
    customPurpose: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  counts: { documentCount: number; folderCount: number },
): Dataroom {
  return {
    id: room.id,
    name: room.name,
    description: room.description,
    isArchived: room.isArchived,
    enableQA: room.enableQA,
    roomOnlyUploads: room.roomOnlyUploads,
    purposeType: room.purposeType,
    customPurpose: room.customPurpose,
    documentCount: counts.documentCount,
    folderCount: counts.folderCount,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}

export async function listDatarooms(
  actor: ApiActor,
  filters: ListDataroomsFilters,
): Promise<{
  rooms: Awaited<ReturnType<typeof getRooms>>["rooms"];
  total: number;
}> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot list datarooms");
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return { rooms: [], total: 0 };
  }

  const page = optionalPageQuery({
    page: filters.page,
    perPage: filters.perPage,
  });

  const result = await getRooms({
    organizationId: actor.organizationId,
    userId: actor.userId,
    scope: actor.scope,
    isArchived: filters.isArchived ?? false,
    ...(filters.take !== undefined
      ? {
          take: filters.take,
          after: filters.after,
          before: filters.before,
          order: filters.order,
        }
      : page
        ? { page: page.page, perPage: page.perPage }
        : {}),
    ...(actor.dataroomIds ? { ids: actor.dataroomIds } : {}),
    ...(filters.tagIds?.length ? { tagIds: filters.tagIds } : {}),
  });

  return { rooms: result.rooms, total: result.total };
}

export async function findDataroom(
  actor: ApiActor,
  id: string,
): Promise<Dataroom | null> {
  if (actor.linkIds) {
    const link = await db.query.Link.findFirst({
      columns: { id: true },
      where: {
        id: { in: actor.linkIds },
        dataRoomId: id,
        organizationId: actor.organizationId,
      },
    });
    if (!link) return null;
  }
  if (!dataroomAllowed(actor, id)) return null;

  // Match session room gate: org admins are not blocked by exclusion.
  if (!(await roomVisibleToActor(id, actor))) {
    return null;
  }

  const row = await db.query.dataRoom.findFirst({
    columns: {
      id: true,
      ownerId: true,
      name: true,
      description: true,
      isArchived: true,
      enableQA: true,
      roomOnlyUploads: true,
      purposeType: true,
      customPurpose: true,
      createdAt: true,
      updatedAt: true,
    },
    where: { id, organizationId: actor.organizationId },
  });
  if (!row) return null;

  return toDataroom(row, await roomCounts(id));
}

export async function createDataroom(
  actor: ApiActor,
  input: CreateDataroomInput,
): Promise<Dataroom> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot create datarooms");
  if (actor.dataroomIds) {
    throw new ApiError({
      code: "not_found",
      message: "Not found",
    });
  }

  const name = input.name.trim();
  if (!name) {
    throw new ApiError({ code: "bad_request", message: "Name is required" });
  }

  const translate = await serverMsgTranslator();
  const purposeError = validatePurpose(
    undefined,
    input.purposeType,
    input.customPurpose,
  );
  if (purposeError) {
    throw new ApiError({
      code: "bad_request",
      message: translate(purposeError),
    });
  }
  const purpose = normalizePurposeInput(
    input.purposeType ?? null,
    input.customPurpose ?? null,
  );

  const result = await createDataroomCore({
    organizationId: actor.organizationId,
    ownerId: actor.userId,
    name,
    description: input.description ?? null,
    purposeType: purpose.purposeType,
    customPurpose: purpose.customPurpose,
    userId: actor.userId,
  });
  if (!result.ok) mapCrudError(result.error);

  const room = result.data.dataRoom;
  enqueueWebhooks(actor.organizationId, result.data.dispatch);
  auditRoomCreated({
    organizationId: actor.organizationId,
    dataRoomId: room.id,
    user: { id: actor.userId, name: null, email: "" },
    dataroom: { id: room.id, name: room.name },
  });

  return toDataroom(room, { documentCount: 0, folderCount: 0 });
}

export async function updateDataroom(
  actor: ApiActor,
  id: string,
  input: UpdateDataroomInput,
  ifMatch?: number | null,
  existing?: Pick<Dataroom, "purposeType" | "customPurpose">,
): Promise<Dataroom | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot update datarooms");
  // The session gateway already loaded and access-checked this room; v1 and
  // other callers still gate through findDataroom.
  const current = existing ?? (await findDataroom(actor, id));
  if (!current) return null;

  if (
    input.name === undefined &&
    input.description === undefined &&
    input.isArchived === undefined &&
    input.enableQA === undefined &&
    input.roomOnlyUploads === undefined &&
    input.purposeType === undefined &&
    input.customPurpose === undefined
  ) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }

  let existingPurpose: {
    purposeType: string | null;
    customPurpose: string | null;
  } | null = null;
  if (input.purposeType !== undefined || input.customPurpose !== undefined) {
    existingPurpose = {
      purposeType: current.purposeType,
      customPurpose: current.customPurpose,
    };
    const translate = await serverMsgTranslator();
    const purposeError = validatePurpose(
      undefined,
      input.purposeType !== undefined
        ? input.purposeType
        : existingPurpose.purposeType,
      input.customPurpose !== undefined
        ? input.customPurpose
        : existingPurpose.customPurpose,
    );
    if (purposeError) {
      throw new ApiError({
        code: "bad_request",
        message: translate(purposeError),
      });
    }
  }

  const patch: DataroomPatch = {};
  if (input.name !== undefined) patch.name = input.name.trim();
  if (input.description !== undefined) patch.description = input.description;
  if (input.isArchived !== undefined) patch.isArchived = input.isArchived;
  if (input.enableQA !== undefined) patch.enableQA = input.enableQA;
  if (input.roomOnlyUploads !== undefined) {
    patch.roomOnlyUploads = input.roomOnlyUploads;
  }
  if (input.purposeType !== undefined) {
    const purpose = normalizePurposeInput(
      input.purposeType,
      input.customPurpose !== undefined
        ? input.customPurpose
        : (existingPurpose?.customPurpose ?? null),
    );
    patch.purposeType = purpose.purposeType;
    patch.customPurpose = purpose.customPurpose;
  } else if (input.customPurpose !== undefined) {
    const purpose = normalizePurposeInput(
      existingPurpose?.purposeType ?? null,
      input.customPurpose,
    );
    patch.purposeType = purpose.purposeType;
    patch.customPurpose = purpose.customPurpose;
  }

  const result = await updateDataroomCore({
    organizationId: actor.organizationId,
    id,
    patch,
    seesAll: isAdmin(actor.role),
    qaFeatureAllowed:
      input.enableQA === true
        ? await featureAllowed(actor.organizationId, "qa")
        : false,
    userId: actor.userId,
    ifMatch,
  });
  if (!result.ok) {
    if (result.error === "not_found") return null;
    mapCrudError(result.error);
  }

  const { dataRoom: room, previous } = result.data;
  const user = { id: actor.userId, name: null, email: "" };

  enqueueWebhooks(actor.organizationId, result.data.dispatch);

  const renamed = input.name !== undefined && previous.name !== room.name;
  const settingsChanges = roomSettingsDiff(previous, room);
  if (renamed && Object.keys(settingsChanges).length > 0) {
    auditRoomUpdated({
      organizationId: actor.organizationId,
      dataRoomId: room.id,
      user,
      dataroom: { id: room.id, name: room.name },
      changes: settingsChanges,
      previousName: previous.name,
    });
  } else if (renamed) {
    auditRoomRenamed({
      organizationId: actor.organizationId,
      dataRoomId: room.id,
      user,
      dataroom: { id: room.id, name: room.name },
      previousName: previous.name,
    });
  } else {
    auditRoomUpdated({
      organizationId: actor.organizationId,
      dataRoomId: room.id,
      user,
      dataroom: { id: room.id, name: room.name },
      changes: settingsChanges,
    });
  }

  if (input.isArchived !== undefined) {
    if (room.isArchived) {
      auditRoomArchived({
        organizationId: actor.organizationId,
        dataRoomId: room.id,
        user,
        dataroom: { id: room.id, name: room.name },
      });
    } else {
      auditRoomUnarchived({
        organizationId: actor.organizationId,
        dataRoomId: room.id,
        user,
        dataroom: { id: room.id, name: room.name },
      });
    }
  }

  return toDataroom(room, await roomCounts(room.id));
}
