"use server";

import { z } from "zod";

import { and, db, eq, inArray, isNull } from "@hvelv/db";
import {
  AgreementResponse,
  document,
  Link,
  LinkPreset,
} from "@hvelv/db/schema";
import { documentIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import { documentIdsWithViewAcceptances } from "@/features/agreements/server/agreementGuard";
import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { bumpDocumentLinkCounts } from "@/features/documents/server/service/documentCounters";
import { assertAgreementAttachment } from "@/features/links/server/core/agreementAttachment";
import { revalidateLinks } from "@/features/links/server/status/cacheTags";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError, fromZodError } from "@/lib/api/errors";
import { deleteDocFiles } from "@/lib/storage/deleteDocFiles";

const archiveAgreementSchema = z.object({
  documentId: documentIdSchema,
  organizationId: organizationIdSchema,
  replacementDocumentId: z.string().optional(),
  disableLinks: z.boolean().optional().default(false),
});

interface ArchiveAgreementOptions {
  documentId: string;
  organizationId: string;
  replacementDocumentId?: string | undefined;
  disableLinks?: boolean | undefined;
}

export const archiveAgreement = withActionAuthAndOrg<
  ArchiveAgreementOptions,
  { affectedLinksCount: number }
>(
  async (
    context: OrgActionContext,
    params: ArchiveAgreementOptions,
  ): Promise<ActionOutcome<{ affectedLinksCount: number }>> => {
    const {
      documentId,
      organizationId,
      replacementDocumentId,
      disableLinks = false,
    } = params;

    const validationResult = archiveAgreementSchema.safeParse({
      documentId,
      organizationId,
      replacementDocumentId,
      disableLinks,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    await assertDocumentAccess(finalOrganizationId, documentId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });
    const agreement = await db.query.document.findFirst({
      columns: {
        id: true,
        name: true,
        isArchived: true,
      },
      where: {
        id: documentId,
        organizationId: finalOrganizationId,
        deletedAt: { isNull: true },
        status: "active",
        isAgreement: true,
      },
    });

    if (!agreement) {
      return {
        success: false,
        error: "Agreement not found",
      };
    }

    if (agreement.isArchived) {
      return {
        success: false,
        error: "Agreement is already archived",
      };
    }

    if (replacementDocumentId === documentId) {
      return {
        success: false,
        error:
          "Replacement agreement must be different from the archived agreement",
      };
    }

    let affectedLinksCount = 0;
    await db.transaction(async (tx) => {
      const [lockedAgreement] = await tx
        .select({ id: document.id, isArchived: document.isArchived })
        .from(document)
        .where(
          and(
            eq(document.id, documentId),
            eq(document.organizationId, finalOrganizationId),
            eq(document.status, "active"),
            eq(document.isAgreement, true),
            isNull(document.deletedAt),
          ),
        )
        .for("update");

      if (!lockedAgreement) {
        throw new ApiError({
          code: "not_found",
          message: "Agreement not found",
        });
      }
      if (lockedAgreement.isArchived) {
        throw new ApiError({
          code: "conflict",
          message: "Agreement is already archived",
        });
      }

      if (replacementDocumentId) {
        await assertAgreementAttachment(
          tx,
          finalOrganizationId,
          replacementDocumentId,
          {
            userId: context.user.id,
            scope: contentScopeForRole(context.role),
          },
        );
      }

      // Archived links included: a stale pointer would brick later edits
      // (attachment validation requires an active agreement document).
      const affectedLinks = await tx.query.Link.findMany({
        columns: { id: true, documentId: true, isArchived: true },
        where: {
          agreementDocumentId: documentId,
          organizationId: finalOrganizationId,
        },
      });
      affectedLinksCount = affectedLinks.length;
      const affectedLinkIds = affectedLinks.map((link) => link.id);

      await tx
        .update(document)
        .set({ isArchived: true, updatedAt: new Date() })
        .where(
          and(
            eq(document.id, documentId),
            eq(document.organizationId, finalOrganizationId),
          ),
        );

      if (affectedLinkIds.length > 0) {
        if (replacementDocumentId) {
          await tx
            .update(Link)
            .set({
              agreementDocumentId: replacementDocumentId,
              updatedAt: new Date(),
            })
            .where(
              and(
                inArray(Link.id, affectedLinkIds),
                eq(Link.organizationId, finalOrganizationId),
              ),
            );
          await revalidateLinks(tx, affectedLinkIds);
        } else if (disableLinks) {
          // Archive AND detach: keeping the pointer would make the link
          // un-unarchivable once the agreement stays archived.
          await tx
            .update(Link)
            .set({
              isArchived: true,
              agreementDocumentId: null,
              enableAgreement: false,
              updatedAt: new Date(),
            })
            .where(
              and(
                inArray(Link.id, affectedLinkIds),
                eq(Link.organizationId, finalOrganizationId),
              ),
            );
          await revalidateLinks(tx, affectedLinkIds);
        } else {
          await tx
            .update(Link)
            .set({
              agreementDocumentId: null,
              enableAgreement: false,
              updatedAt: new Date(),
            })
            .where(
              and(
                inArray(Link.id, affectedLinkIds),
                eq(Link.organizationId, finalOrganizationId),
              ),
            );
          await revalidateLinks(tx, affectedLinkIds);
        }
      }

      // linkCount deltas (active links only; agreement counted separately
      // from the main document unless they are the same document).
      if (affectedLinks.length > 0) {
        const deltas = new Map<string, number>();
        const bump = (id: string | null | undefined, delta: number) => {
          if (id) deltas.set(id, (deltas.get(id) ?? 0) + delta);
        };
        for (const affected of affectedLinks) {
          if (affected.isArchived) continue;
          bump(documentId, -1);
          if (replacementDocumentId) {
            if (replacementDocumentId !== affected.documentId) {
              bump(replacementDocumentId, 1);
            }
          } else if (disableLinks) {
            if (affected.documentId !== documentId) {
              bump(affected.documentId, -1);
            }
          }
        }
        await bumpDocumentLinkCounts(tx, deltas, finalOrganizationId);
      }

      await tx
        .update(LinkPreset)
        .set({
          ...(replacementDocumentId
            ? { agreementDocumentId: replacementDocumentId }
            : { agreementDocumentId: null, enableAgreement: false }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(LinkPreset.agreementDocumentId, documentId),
            eq(LinkPreset.organizationId, finalOrganizationId),
          ),
        );
    });

    return {
      success: true,
      data: { affectedLinksCount },
    };
  },
  { minRole: "admin" },
);

const unarchiveAgreementSchema = z.object({
  documentId: documentIdSchema,
  organizationId: organizationIdSchema,
});

interface UnarchiveAgreementOptions {
  documentId: string;
  organizationId: string;
}

export const unarchiveAgreement = withActionAuthAndOrg<
  UnarchiveAgreementOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: UnarchiveAgreementOptions,
  ): Promise<ActionOutcome<void>> => {
    const { documentId, organizationId } = params;

    const validationResult = unarchiveAgreementSchema.safeParse({
      documentId,
      organizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    await assertDocumentAccess(finalOrganizationId, documentId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });

    const agreement = await db.query.document.findFirst({
      columns: {
        id: true,
        name: true,
        isArchived: true,
      },
      where: {
        id: documentId,
        organizationId: finalOrganizationId,
        deletedAt: { isNull: true },
        status: "active",
        isAgreement: true,
      },
    });

    if (!agreement) {
      return {
        success: false,
        error: "Agreement not found",
      };
    }

    if (!agreement.isArchived) {
      return {
        success: false,
        error: "Agreement is not archived",
      };
    }

    await db
      .update(document)
      .set({ isArchived: false, updatedAt: new Date() })
      .where(
        and(
          eq(document.id, documentId),
          eq(document.organizationId, finalOrganizationId),
        ),
      );

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);

const deleteAgreementSchema = z.object({
  documentId: documentIdSchema,
  organizationId: organizationIdSchema,
});

interface AgreementDeleteOptions {
  documentId: string;
  organizationId: string;
}

export const deleteAgreement = withActionAuthAndOrg<
  AgreementDeleteOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: AgreementDeleteOptions,
  ): Promise<ActionOutcome<void>> => {
    const { documentId, organizationId } = params;

    const validationResult = deleteAgreementSchema.safeParse({
      documentId,
      organizationId,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    await assertDocumentAccess(finalOrganizationId, documentId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });

    const agreement = await db.query.document.findFirst({
      columns: {
        id: true,
        name: true,
        isArchived: true,
        storageType: true,
        originalFilePath: true,
        externalUri: true,
      },
      where: {
        id: documentId,
        organizationId: finalOrganizationId,
        deletedAt: { isNull: true },
        status: "active",
        isAgreement: true,
      },
      with: {
        DocumentVersions: {
          columns: {
            storageType: true,
            originalFilePath: true,
            externalUri: true,
            transcodedFilePath: true,
            convertedPdfPath: true,
            bucket: true,
            region: true,
            provider: true,
            endpoint: true,
            credentialId: true,
            keyPrefix: true,
            forcePathStyle: true,
          },
          with: {
            pages: {
              columns: { originalPath: true },
            },
          },
        },
      },
    });

    if (!agreement) {
      return {
        success: false,
        error: "Agreement not found",
      };
    }

    if (!agreement.isArchived) {
      return {
        success: false,
        error: "Agreement must be archived before deletion",
      };
    }

    await db.transaction(async (tx) => {
      const [lockedAgreement] = await tx
        .select({ id: document.id, isArchived: document.isArchived })
        .from(document)
        .where(
          and(
            eq(document.id, documentId),
            eq(document.organizationId, finalOrganizationId),
            eq(document.status, "active"),
            eq(document.isAgreement, true),
            isNull(document.deletedAt),
          ),
        )
        .for("update");

      if (!lockedAgreement) {
        throw new ApiError({
          code: "not_found",
          message: "Agreement not found",
        });
      }
      if (!lockedAgreement.isArchived) {
        throw new ApiError({
          code: "conflict",
          message: "Agreement must be archived before deletion",
        });
      }

      const acceptanceCount = await tx.$count(
        AgreementResponse,
        eq(AgreementResponse.documentId, documentId),
      );
      if (acceptanceCount > 0) {
        throw new ApiError({
          code: "conflict",
          message:
            "Cannot delete an agreement with acceptance history. Accepted agreements are retained for record keeping.",
        });
      }
      // Views on this document may hold acceptances of another agreement:
      // deleting cascades those views and their immutable records.
      if ((await documentIdsWithViewAcceptances(tx, [documentId])).size > 0) {
        throw new ApiError({
          code: "conflict",
          message:
            "Cannot delete an agreement with acceptance history. Accepted agreements are retained for record keeping.",
        });
      }

      // Direct links cascade-delete with the document: refuse instead of
      // silently removing them (archive with a replacement first).
      const directLinkCount = await tx.$count(
        Link,
        and(
          eq(Link.documentId, documentId),
          eq(Link.organizationId, finalOrganizationId),
        ),
      );
      if (directLinkCount > 0) {
        throw new ApiError({
          code: "conflict",
          message:
            "Links point directly at this agreement document. Archive it with a replacement or remove those links first.",
        });
      }

      const affectedLinks = await tx.query.Link.findMany({
        columns: { id: true },
        where: {
          agreementDocumentId: documentId,
          organizationId: finalOrganizationId,
        },
      });
      const affectedLinkIds = affectedLinks.map((link) => link.id);

      await tx
        .update(Link)
        .set({ agreementDocumentId: null, enableAgreement: false })
        .where(
          and(
            eq(Link.agreementDocumentId, documentId),
            eq(Link.organizationId, finalOrganizationId),
          ),
        );
      await tx
        .update(LinkPreset)
        .set({ agreementDocumentId: null, enableAgreement: false })
        .where(
          and(
            eq(LinkPreset.agreementDocumentId, documentId),
            eq(LinkPreset.organizationId, finalOrganizationId),
          ),
        );
      await revalidateLinks(tx, affectedLinkIds);
      await tx
        .delete(document)
        .where(
          and(
            eq(document.id, documentId),
            eq(document.organizationId, finalOrganizationId),
          ),
        );
    });

    // Purge storage after commit; failures only orphan objects. deleteDocFiles routes by
    // storage type, but derived objects (transcodes, rendered pages) are always S3.
    const docFileError = await deleteDocFiles(finalOrganizationId, [
      {
        storageType: agreement.storageType,
        originalFilePath: agreement.originalFilePath,
        externalUri: agreement.externalUri,
        versions: agreement.DocumentVersions,
      },
    ]);
    if (docFileError.error) {
      console.error(docFileError.error, {
        organizationId: finalOrganizationId,
        documentId,
      });
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);
