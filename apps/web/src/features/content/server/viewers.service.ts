import "server-only";

import { db, eq } from "@hvelv/db";
import { View, Viewer } from "@hvelv/db/schema";
import { optionalPageQuery } from "@hvelv/shared/api/pagination";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";

import { assertListDataroomScope, type ApiActor } from "@/features/auth/server";
import {
  getViewers,
  type Viewers,
} from "@/features/content/server/queries/viewers";
import {
  getViewer,
  type ViewerDetail,
} from "@/features/content/server/queries/viewers/viewer";
import type { CreatedAtFilterOptions } from "@/features/content/shared/tables/params/tableParams.ts";
import { assertTagsInOrgTx } from "@/features/tags/server";
import type { CursorPosition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { buildObjectDispatch } from "@/lib/webhooks/objectDispatch";

export type ListViewersFilters = {
  page?: number | undefined;
  perPage?: number | undefined;
  search?: string | undefined;
  dataroomId?: string | undefined;
  isArchived?: boolean | undefined;
  sort?: string | undefined;
  tagIds?: string[] | undefined;
  lastActivity?: CreatedAtFilterOptions | undefined;
  verifiedOnly?: boolean | undefined;
  downloadedOnly?: boolean | undefined;
  invited?: "yes" | "no" | undefined;
  internal?: "yes" | "no" | undefined;
  take?: number | undefined;
  after?: CursorPosition | undefined;
  before?: CursorPosition | undefined;
  order?: "asc" | "desc" | undefined;
};
export async function listViewers(
  actor: ApiActor,
  filters: ListViewersFilters,
): Promise<Viewers> {
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return { viewers: [], total: 0, pageCount: 0, servedPage: 1 };
  }
  assertListDataroomScope(
    actor,
    filters.dataroomId,
    "Link-scoped keys cannot list viewers",
  );
  if (
    filters.dataroomId &&
    !(await roomVisibleToActor(filters.dataroomId, actor))
  ) {
    return { viewers: [], total: 0, pageCount: 0, servedPage: 1 };
  }
  const page = optionalPageQuery({
    page: filters.page,
    perPage: filters.perPage,
  });
  return getViewers({
    organizationId: actor.organizationId,
    callerUserId: actor.userId,
    callerMemberRole: actor.role,
    callerScope: actor.scope,
    page: page?.page,
    perPage: page?.perPage,
    search: filters.search,
    roomId: filters.dataroomId,
    isArchived: filters.isArchived,
    sort: filters.sort,
    tagIds: filters.tagIds,
    lastActivity: filters.lastActivity,
    verifiedOnly: filters.verifiedOnly,
    downloadedOnly: filters.downloadedOnly,
    invited: filters.invited,
    internal: filters.internal,
    take: filters.take,
    after: filters.after,
    before: filters.before,
    order: filters.order,
  });
}
export type CreateViewerInput = {
  email: string;
  isInternal?: boolean | undefined;
  tags?: string[] | undefined;
};

/** Create (or fetch existing) contact by unique org email. */
export async function createViewer(
  actor: ApiActor,
  input: CreateViewerInput,
): Promise<ViewerDetail | null> {
  if (actor.linkIds || actor.dataroomIds) return null;
  const email = input.email.trim().toLowerCase();
  // Viewer tags are org taxonomy ids — reject foreign/unbounded input (v1 schema accepts arbitrary
  // strings); existence re-validated under lock inside the insert tx below.
  const tagIds = input.tags ? [...new Set(input.tags)] : null;
  if (tagIds && tagIds.length > MAX_TAGS_PER_ENTITY) {
    throw new ApiError({
      code: "bad_request",
      message: "Too many tags",
    });
  }
  const { rows, dispatch } = await db.transaction(async (tx) => {
    if (tagIds?.length) {
      await assertTagsInOrgTx(tx, actor.organizationId, tagIds);
    }
    const rows = await tx
      .insert(Viewer)
      .values({
        organizationId: actor.organizationId,
        email,
        isInternal: input.isInternal ?? false,
        tags: tagIds,
      })
      .onConflictDoNothing({
        target: [Viewer.organizationId, Viewer.email],
      })
      .returning({ id: Viewer.id });
    if (rows[0]) {
      const dispatch = await buildObjectDispatch({
        tx,
        organizationId: actor.organizationId,
        object: "viewer",
        action: "created",
        subject: { kind: "viewer", id: rows[0].id, email, name: null },
        userId: actor.userId,
      });
      return { rows, dispatch };
    }
    return { rows, dispatch: null };
  });
  const [inserted] = rows;
  if (dispatch) enqueueWebhooks(actor.organizationId, dispatch);
  const viewerId =
    inserted?.id ??
    (
      await db.query.Viewer.findFirst({
        columns: { id: true },
        where: { organizationId: actor.organizationId, email },
      })
    )?.id;
  if (!viewerId) return null;
  return findViewer(actor, viewerId);
}

export async function findViewer(
  actor: ApiActor,
  id: string,
): Promise<ViewerDetail | null> {
  if (actor.linkIds || actor.dataroomIds) return null;
  return getViewer({
    viewerId: id,
    organizationId: actor.organizationId,
    callerUserId: actor.userId,
    callerMemberRole: actor.role,
    callerScope: actor.scope,
  });
}
export type UpdateViewerInput = {
  isArchived?: boolean | undefined;
  name?: string | null | undefined;
};
export async function updateViewer(
  actor: ApiActor,
  id: string,
  input: UpdateViewerInput,
): Promise<{
  id: string;
  email: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
} | null> {
  if (actor.linkIds || actor.dataroomIds) return null;
  const existing = await findViewer(actor, id);
  if (!existing) return null;
  if (input.isArchived === undefined && input.name === undefined) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }
  let viewer = {
    id: existing.id,
    email: existing.email,
    isArchived: existing.isArchived,
    createdAt: existing.createdAt,
    updatedAt: existing.updatedAt,
  };
  let dispatch: Dispatch | null = null;
  let missing = false;
  const readDispatch = (): Dispatch | null => dispatch;
  const wasMissing = (): boolean => missing;
  await db.transaction(async (tx) => {
    if (input.isArchived !== undefined) {
      const [updated] = await tx
        .update(Viewer)
        .set({ isArchived: input.isArchived })
        .where(
          andAll(
            eq(Viewer.id, id),
            eq(Viewer.organizationId, actor.organizationId),
          ),
        )
        .returning({
          id: Viewer.id,
          email: Viewer.email,
          isArchived: Viewer.isArchived,
          createdAt: Viewer.createdAt,
          updatedAt: Viewer.updatedAt,
        });
      if (!updated) {
        missing = true;
        return;
      }
      viewer = updated;
      if (input.isArchived && !existing.isArchived) {
        dispatch = await buildObjectDispatch({
          tx,
          organizationId: actor.organizationId,
          object: "viewer",
          action: "archived",
          subject: {
            kind: "viewer",
            id: updated.id,
            email: updated.email,
            name: null,
          },
          userId: actor.userId,
          updatedFields: ["isArchived"],
        });
      }
    }
    if (input.name != null) {
      const latestView = await tx.query.View.findFirst({
        columns: { id: true },
        where: { viewerId: id, organizationId: actor.organizationId },
        orderBy: { viewedAt: "desc" },
      });
      if (latestView) {
        await tx
          .update(View)
          .set({ viewerName: input.name })
          .where(eq(View.id, latestView.id));
        dispatch = await buildObjectDispatch({
          tx,
          organizationId: actor.organizationId,
          object: "viewer",
          action: "updated",
          subject: {
            kind: "viewer",
            id,
            email: existing.email,
            name: input.name,
          },
          userId: actor.userId,
          updatedFields: ["name"],
        });
      }
    }
  });
  enqueueWebhooks(actor.organizationId, readDispatch());
  if (wasMissing()) return null;
  return viewer;
}
