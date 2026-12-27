"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { and, db, eq, inArray } from "@hvelv/db";
import { View, Viewer } from "@hvelv/db/schema";
import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { getViewer } from "@/features/content/server/queries/viewers/viewer";
import { fromZodError } from "@/lib/api/errors";
import { buildDispatchBatch } from "@/lib/webhooks/buildDispatch";
import { emitWebhook } from "@/lib/webhooks/emit";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { dedupeIds } from "./_bulk";

const archiveViewerSchema = z
  .object({
    organizationId: organizationIdSchema,
    viewerId: z.string().min(1, "Viewer ID is required").optional(),
    viewerIds: z
      .array(z.string().min(1, "Viewer ID is required"))
      .max(1000, "Too many viewers")
      .optional(),
  })
  .refine(
    (data) => data.viewerId || (data.viewerIds && data.viewerIds.length > 0),
    {
      error: "Either viewerId or viewerIds must be provided",
      path: ["viewerId"],
    },
  );

interface ArchiveViewerOptions {
  organizationId: string;
  viewerId?: string | undefined;
  viewerIds?: string[] | undefined;
}

function revalidateContactPaths(orgSlug: string, viewerId?: string) {
  revalidatePath(`/organization/${orgSlug}/contacts`);
  if (viewerId) {
    revalidatePath(`/organization/${orgSlug}/contacts/${viewerId}`);
  }
}

export const archiveViewer = withActionAuthAndOrg<ArchiveViewerOptions, void>(
  async (
    context: OrgActionContext,
    params: ArchiveViewerOptions,
  ): Promise<ActionOutcome<void>> => {
    const { viewerId, viewerIds, organizationId } = params;

    const validationResult = archiveViewerSchema.safeParse({
      organizationId,
      viewerId,
      viewerIds,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;
    const idsToArchive = dedupeIds(viewerIds || (viewerId ? [viewerId] : []));

    if (idsToArchive.length === 0) {
      return {
        success: false,
        error: "No viewer IDs provided for archiving/unarchiving",
      };
    }

    const viewers = await db.query.Viewer.findMany({
      columns: {
        id: true,
        email: true,
        isArchived: true,
      },
      where: { id: { in: idsToArchive }, organizationId: finalOrganizationId },
      with: {
        Organization: {
          columns: { slug: true },
        },
      },
    });

    if (viewers.length !== idsToArchive.length) {
      return {
        success: false,
        error: "One or more viewers not found or you don't have access",
      };
    }

    if (!isAdmin(context.role)) {
      const accessible = await Promise.all(
        idsToArchive.map((id) =>
          getViewer({
            viewerId: id,
            organizationId: finalOrganizationId,
            callerUserId: context.user.id,
            callerScope: contentScopeForRole(context.role),
          }),
        ),
      );
      if (accessible.some((viewer) => !viewer)) {
        return {
          success: false,
          error: "One or more viewers not found or you don't have access",
        };
      }
    }

    const allArchived = viewers.every((v) => v.isArchived);
    const allUnarchived = viewers.every((v) => !v.isArchived);

    const targetIsArchivedStatus = allUnarchived ? true : !allArchived;

    const changedViewers = viewers.filter(
      (v) => v.isArchived !== targetIsArchivedStatus,
    );
    const dispatches = await db.transaction(async (tx) => {
      await tx
        .update(Viewer)
        .set({
          isArchived: targetIsArchivedStatus,
          updatedAt: new Date(),
        })
        .where(
          and(
            inArray(Viewer.id, idsToArchive),
            eq(Viewer.organizationId, finalOrganizationId),
          ),
        );
      if (changedViewers.length === 0) return [];
      return buildDispatchBatch({
        tx,
        organizationId: finalOrganizationId,
        operation: {
          object: "viewer",
          action: targetIsArchivedStatus ? "archived" : "unarchived",
        },
        payloads: changedViewers.map((v) => ({
          organization_id: finalOrganizationId,
          viewer: { id: v.id, email: v.email },
        })),
        userId: context.user.id,
      });
    });
    enqueueWebhooks(finalOrganizationId, dispatches);

    const orgSlug = viewers[0]?.Organization.slug;
    if (orgSlug) {
      revalidateContactPaths(orgSlug);
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "member" },
);

const renameViewerSchema = z.object({
  organizationId: organizationIdSchema,
  viewerId: z.string().min(1, "Viewer ID is required"),
  name: nameField({ trim: true }),
});

interface RenameViewerOptions {
  organizationId: string;
  viewerId: string;
  name: string;
}

/** Renames via the viewerName on their most recent view. */
export const renameViewer = withActionAuthAndOrg<RenameViewerOptions, void>(
  async (
    context: OrgActionContext,
    params: RenameViewerOptions,
  ): Promise<ActionOutcome<void>> => {
    const { viewerId, name, organizationId } = params;

    const validationResult = renameViewerSchema.safeParse({
      organizationId,
      viewerId,
      name,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    const viewer = await db.query.Viewer.findFirst({
      columns: { id: true, email: true },
      where: { id: viewerId, organizationId: finalOrganizationId },
    });

    if (!viewer) {
      return {
        success: false,
        error: "Contact not found or you don't have access",
      };
    }

    if (!isAdmin(context.role)) {
      const accessible = await getViewer({
        viewerId,
        organizationId: finalOrganizationId,
        callerUserId: context.user.id,
        callerScope: contentScopeForRole(context.role),
      });
      if (!accessible) {
        return {
          success: false,
          error: "Contact not found or you don't have access",
        };
      }
    }

    const latestView = await db.query.View.findFirst({
      columns: { id: true },
      where: { viewerId, organizationId: finalOrganizationId },
      orderBy: { viewedAt: "desc" },
    });

    if (!latestView) {
      return {
        success: false,
        error: "This contact has no views yet, so the name cannot be changed",
      };
    }

    await db.transaction(async (tx) => {
      await tx
        .update(View)
        .set({ viewerName: name })
        .where(
          and(
            eq(View.id, latestView.id),
            eq(View.organizationId, finalOrganizationId),
          ),
        );
      await emitWebhook({
        tx,
        organizationId: finalOrganizationId,
        operation: { object: "viewer", action: "updated" },
        record: {
          organization_id: finalOrganizationId,
          viewer: { id: viewerId, email: viewer.email, name },
        },
        userId: context.user.id,
      });
    });

    revalidateContactPaths(context.organization.slug, viewerId);

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "member" },
);
