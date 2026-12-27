"use server";

import { z } from "zod";

import { db, eq, isNull, ne } from "@hvelv/db";
import { document } from "@hvelv/db/schema";
import { documentIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { hasLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { nameKeyOf } from "@/features/content/server/nodes/service/helpers/naming/nameKey";
import { uniqueDisplayName } from "@/features/documents/server/create/createDocument";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { fromZodError } from "@/lib/api/errors";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

const setLibraryVisibleSchema = z.object({
  documentId: documentIdSchema,
  libraryVisible: z.boolean(),
  organizationId: organizationIdSchema,
});

interface LibraryVisibilityOptions {
  documentId: string;
  libraryVisible: boolean;
  organizationId: string;
}

/** Show/hide in All Documents by creating or deleting the LIBRARY placement. */
export const setLibraryVisible = withActionAuthAndOrg<
  LibraryVisibilityOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: LibraryVisibilityOptions,
  ): Promise<ActionOutcome<void>> => {
    const validationResult = setLibraryVisibleSchema.safeParse(params);
    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const { documentId, libraryVisible } = validationResult.data;
    const organizationId = context.organization.id;
    await assertDocumentAccess(organizationId, documentId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    const doc = await db.query.document.findFirst({
      columns: {
        id: true,
        name: true,
      },
      where: { id: documentId, organizationId, status: "active" },
      with: {
        nodes: {
          columns: { id: true },
          where: { spaceType: "DATAROOM", status: "active" },
          limit: 1,
        },
      },
    });

    if (!doc) {
      return {
        success: false,
        error: "Document not found or you don't have access",
      };
    }

    const personalPlacement = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.documentId, documentId),
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "PERSONAL"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
    });
    if (personalPlacement) {
      return {
        success: false,
        error: "Personal documents stay private and cannot join All Documents",
      };
    }

    const currentlyVisible = await hasLibraryPlacement(db, documentId, {
      organizationId,
    });
    if (currentlyVisible === libraryVisible) {
      return { success: true, data: undefined };
    }

    if (!libraryVisible && doc.nodes.length === 0) {
      return {
        success: false,
        error:
          "Cannot hide from All Documents: document must belong to at least one data room",
      };
    }

    let nextName = doc.name;
    if (libraryVisible) {
      const rootSiblings = await db.query.node.findMany({
        columns: { name: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              eq(t.spaceType, "LIBRARY"),
              isNull(t.parentId),
              eq(t.status, "active"),
              // Include folders (null documentId); exclude this doc's placement.
              orAll(isNull(t.documentId), ne(t.documentId, documentId)),
            ),
        },
      });
      const usedLower = new Set(rootSiblings.map((row) => nameKeyOf(row.name)));
      try {
        nextName = uniqueDisplayName(doc.name, usedLower);
      } catch {
        return {
          success: false,
          error: "Too many documents with similar names at library root",
        };
      }
    }

    await db.transaction(async (tx) => {
      const { createLibraryPlacement, permanentDeleteNode } =
        await import("@/features/content/server/nodes/service");
      const existingPlacements = await tx.query.node.findMany({
        columns: { id: true, status: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.documentId, documentId),
              eq(t.organizationId, organizationId),
              eq(t.spaceType, "LIBRARY"),
              eq(t.nodeType, "DOCUMENT"),
            ),
        },
      });
      if (libraryVisible) {
        const { moveNode, renameNode } =
          await import("@/features/content/server/nodes/service");
        const active = existingPlacements.filter(
          (existingPlacement) => existingPlacement.status === "active",
        );
        if (active.length === 0) {
          await createLibraryPlacement(tx, {
            organizationId,
            documentId,
            name: nextName,
            actorId: context.user.id,
          });
        } else {
          const [first, ...rest] = active;
          if (first) {
            if (nextName !== doc.name) {
              await renameNode(tx, {
                nodeId: first.id,
                name: nextName,
                overridden: false,
              });
            }
            await moveNode(tx, { nodeId: first.id, parentId: null });
          }
          for (const dup of rest) {
            await permanentDeleteNode(tx, { nodeId: dup.id });
          }
        }
      } else {
        // Delete the LIBRARY node (not trash - the doc stays in its rooms).
        for (const placement of existingPlacements) {
          await permanentDeleteNode(tx, { nodeId: placement.id });
        }
      }

      if (nextName !== doc.name) {
        await tx
          .update(document)
          .set({ name: nextName, updatedAt: new Date() })
          .where(
            andAll(
              eq(document.id, documentId),
              eq(document.organizationId, organizationId),
            ),
          );
      }
    });

    return { success: true, data: undefined };
  },
  { minRole: "member" },
);
