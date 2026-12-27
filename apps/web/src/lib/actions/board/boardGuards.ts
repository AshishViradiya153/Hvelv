import type {
  ActionOutcome,
  OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { featureAllowed } from "@/features/billing/server/assertPlanLimit";

import "server-only";

import type { ZodError, ZodType } from "zod";

import { db, eq, exists, sql, type SQL } from "@hvelv/db";
import { dataRoom, dataRoomBoardItem } from "@hvelv/db/schema";

import {
  actionRoomActor,
  type RoomActor as SharedRoomActor,
} from "@/features/datarooms/server/rooms/orgAccess";
import { ApiError, fromZodError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";

function validationError(error: ZodError): ActionOutcome<never> {
  return {
    success: false,
    error: fromZodError(error).error.message,
  };
}

export function parseParams<T>(
  schema: ZodType<T>,
  params: unknown,
): { ok: true; data: T } | { ok: false; result: ActionOutcome<never> } {
  const validation = schema.safeParse(params);
  if (!validation.success) {
    return { ok: false, result: validationError(validation.error) };
  }
  return { ok: true, data: validation.data };
}

type BoardItemTable = typeof dataRoomBoardItem;

export function itemInRoomWhere(
  itemId: string,
  dataRoomId: string,
  organizationId: string,
  t: BoardItemTable,
): SQL {
  return andAll(
    eq(t.id, itemId),
    eq(t.dataRoomId, dataRoomId),
    exists(
      sql`(select 1 from ${dataRoom} where ${dataRoom.id} = ${t.dataRoomId} and ${dataRoom.organizationId} = ${organizationId})`,
    ),
  );
}

export function parentItemInRoomWhere(
  parentItemId: string,
  dataRoomId: string,
  organizationId: string,
  t: BoardItemTable,
): SQL {
  return itemInRoomWhere(parentItemId, dataRoomId, organizationId, t);
}

/** The member acting on a board; the same rule as every room guard. */
export type RoomActor = NonNullable<SharedRoomActor>;

/** The one RoomActor construction from an action context. */
export function roomActor(context: OrgActionContext): RoomActor {
  return actionRoomActor(context);
}

async function findRoomInOrg(
  dataRoomId: string,
  organizationId: string,
  actor: RoomActor,
): Promise<ActionOutcome<{ id: string; isArchived: boolean }>> {
  const dataroom = await db.query.dataRoom.findFirst({
    columns: { id: true, isArchived: true },
    where: { id: dataRoomId, organizationId },
  });

  if (!dataroom) {
    return { success: false, error: "Data room not found" };
  }

  // Same ACL as route-level getRoom: excluded members get not-found.
  if (!(await roomVisibleToActor(dataroom.id, actor))) {
    return { success: false, error: "Data room not found" };
  }

  return { success: true, data: dataroom };
}

export function normalizeAssigneeIds(ids: string[] | undefined): string[] {
  return Array.from(
    new Set(
      (ids ?? []).flatMap((id) => {
        const trimmed = id.trim();
        return trimmed ? [trimmed] : [];
      }),
    ),
  );
}

export async function validateAssignees(
  organizationId: string,
  assigneeIds: string[],
): Promise<ActionOutcome<void>> {
  if (assigneeIds.length === 0) {
    return { success: true, data: undefined };
  }

  const members = await db.query.Member.findMany({
    columns: { userId: true },
    where: { organizationId, userId: { in: assigneeIds } },
  });

  const memberUserIds = new Set(members.map((m) => m.userId));
  const missing = assigneeIds.filter((id) => !memberUserIds.has(id));
  if (missing.length > 0) {
    return {
      success: false,
      error: "All assignees must be members of this organization",
    };
  }

  return { success: true, data: undefined };
}

function failAction<T = never>(error?: string): ActionOutcome<T> {
  return {
    success: false,
    error: error ?? "An error occurred",
  };
}

// Read scope: room in org + caller access. Archived rooms stay readable.
export async function resolveRoomScope(
  dataRoomId: string,
  organizationId: string,
  actor: RoomActor,
): Promise<
  | { ok: true; dataroom: { id: string; isArchived: boolean } }
  | { ok: false; result: ActionOutcome<never> }
> {
  const dataroomResult = await findRoomInOrg(dataRoomId, organizationId, actor);
  if (!dataroomResult.success) {
    return {
      ok: false,
      result: failAction(dataroomResult.error),
    };
  }

  return { ok: true, dataroom: dataroomResult.data };
}

const TASKS_PLAN_ERROR =
  "Tasks require the Advanced plan. Upgrade to manage tasks.";

export const ARCHIVED_TASK_ERROR =
  "Task is archived. Restore it to make changes.";

// Shared item lookup for the task GET handlers; throws 404 when scoped out.
export async function requireBoardItemInRoom(params: {
  itemId: string;
  dataRoomId: string;
  organizationId: string;
  notFoundMessage: string;
}) {
  const item = await db.query.dataRoomBoardItem.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        itemInRoomWhere(
          params.itemId,
          params.dataRoomId,
          params.organizationId,
          t,
        ),
    },
  });
  if (!item) {
    throw new ApiError({
      code: "not_found",
      message: params.notFoundMessage,
    });
  }
  return item;
}

// Mutation guard: plan, room access, archived check. Top of every write.
export async function resolveTaskMutationScope(params: {
  dataRoomId: string;
  organizationId: string;
  actor: RoomActor;
}): Promise<
  | { ok: true; dataroom: { id: string; isArchived: boolean } }
  | { ok: false; result: ActionOutcome<never> }
> {
  if (!(await featureAllowed(params.organizationId, "tasks"))) {
    return { ok: false, result: failAction(TASKS_PLAN_ERROR) };
  }
  const scope = await resolveRoomScope(
    params.dataRoomId,
    params.organizationId,
    params.actor,
  );
  if (!scope.ok) return scope;
  if (scope.dataroom.isArchived) {
    return {
      ok: false,
      result: failAction(
        "This data room is archived. Restore it to make changes.",
      ),
    };
  }
  return scope;
}
