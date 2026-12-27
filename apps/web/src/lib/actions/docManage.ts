import "server-only";

import { z } from "zod";

import { and, db, eq, inArray, ne } from "@hvelv/db";
import { document, DocumentVersion, Link, LinkPreset } from "@hvelv/db/schema";

import {
  AGREEMENT_FILE_TYPE_ERROR_MESSAGE,
  isSupportedAgreementFile,
} from "@/features/agreements/shared";
import { type ApiActor } from "@/features/auth/server/api-key/actor";
import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { assertAgreementsAllowed } from "@/features/documents/server/create/createDocument";
import { dataroomIdsForDocument } from "@/features/documents/server/placement/roomPlacements";
import { updateDocument } from "@/features/documents/server/service/documents.service";
import { revalidateOrgLinkData } from "@/features/links/server/status/cacheTags";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError, fromZodError } from "@/lib/api/errors";
import { auditDocSettingsUpdated } from "@/lib/audit/dataroomAdminAudit";
import { isEffectiveDownloadOnly } from "@/lib/constants/fileTypes";
import {
  MAX_PROCESSING_ATTEMPTS,
  PROCESSING_LEASE_MS,
} from "@/lib/constants/processing";
import { andAll } from "@/lib/db/sqlPredicates";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { emitWebhook } from "@/lib/webhooks/emit";

import {
  renameDocSchema,
  rerunDocProcessingSchema,
  updateDocSettingsSchema,
  type RenameDocOptions,
  type RerunDocProcessingOptions,
} from "./docShared";

export const renameDocument = withActionAuthAndOrg<RenameDocOptions, void>(
  async (
    context: OrgActionContext,
    params: RenameDocOptions,
  ): Promise<ActionOutcome<void>> => {
    const { documentId, name, organizationId } = params;

    const validationResult = renameDocSchema.safeParse({
      documentId,
      organizationId,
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

    // One canonical rename lives in documents.service (sync, clash check, webhook, audit, cache);
    // this action is only the transport shell.
    const actor: ApiActor = {
      organizationId: finalOrganizationId,
      userId: context.user.id,
      role: context.organizationMember.role,
      scope: contentScopeForRole(context.role),
      dataroomIds: null,
      linkIds: null,
    };
    let updated: Awaited<ReturnType<typeof updateDocument>>;
    try {
      updated = await updateDocument(actor, documentId, { name }, context.user);
    } catch (error) {
      if (error instanceof ApiError) {
        return { success: false, error: error.message, code: error.code };
      }
      throw error;
    }
    if (!updated) {
      return {
        success: false,
        error: "Document not found or you don't have access",
      };
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "member" },
);

async function updateDocSettingsHandler(
  context: OrgActionContext,
  params: z.infer<typeof updateDocSettingsSchema>,
): Promise<ActionOutcome<void>> {
  const { documentId, downloadOnly, viewOrientation, isAgreement } = params;

  const finalOrganizationId = context.organization.id;

  await assertDocumentAccess(finalOrganizationId, documentId, {
    userId: context.user.id,
    scope: contentScopeForRole(context.role),
  });

  const documentRow = await db.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      type: true,
      contentType: true,
      fileSize: true,
      downloadOnly: true,
      downloadOnlyIntent: true,
      isAgreement: true,
      viewOrientation: true,
    },
    where: {
      id: documentId,
      organizationId: finalOrganizationId,
      status: "active",
    },
  });

  if (!documentRow) {
    return {
      success: false,
      error: "Document not found or access denied",
    };
  }

  const updateFields: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  let agreementHandledInTx = false;
  if (isAgreement !== undefined) {
    if (isAgreement) {
      if (!documentRow.isAgreement) {
        const placements = await db.query.node.findMany({
          columns: { spaceType: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.documentId, documentId),
                eq(t.organizationId, finalOrganizationId),
                eq(t.status, "active"),
              ),
          },
        });
        const personalOnly =
          placements.length > 0 &&
          placements.every((p) => p.spaceType === "PERSONAL");
        if (personalOnly) {
          return {
            success: false,
            error: "Agreements cannot live in a personal space",
          };
        }
        // Direct document links would serve this file as ordinary content
        // with no clickwrap or acceptance record (retarget refuses the
        // same shape). Refuse the flag while any direct link targets it.
        const directLinkCount = await db.$count(
          Link,
          andAll(
            eq(Link.documentId, documentId),
            eq(Link.organizationId, finalOrganizationId),
            eq(Link.isArchived, false),
            inArray(Link.linkType, ["DOCUMENT_LINK", "DOCUMENT_PERSONAL_LINK"]),
          ),
        );
        if (directLinkCount > 0) {
          return {
            success: false,
            error:
              "Remove direct links to this document before marking it as an agreement",
          };
        }
        await assertAgreementsAllowed(finalOrganizationId);
        if (!isAdmin(context.role)) {
          return {
            success: false,
            error:
              "You do not have permission to mark this document as an agreement.",
          };
        }
        // Lock doc row + re-read primary inside one tx: a concurrent
        // restore must not swap the primary between check and flag.
        const flagged = await db.transaction(async (tx) => {
          const [lockedDoc] = await tx
            .select({ id: document.id })
            .from(document)
            .where(
              and(
                eq(document.id, documentId),
                eq(document.organizationId, finalOrganizationId),
                eq(document.status, "active"),
              ),
            )
            .for("update");
          if (!lockedDoc) return "missing" as const;
          // Re-check direct links under the lock: a link created since
          // the pre-tx check must not be bypassed by the flag.
          const directLinkCount = await tx.$count(
            Link,
            andAll(
              eq(Link.documentId, documentId),
              eq(Link.organizationId, finalOrganizationId),
              eq(Link.isArchived, false),
              inArray(Link.linkType, [
                "DOCUMENT_LINK",
                "DOCUMENT_PERSONAL_LINK",
              ]),
            ),
          );
          if (directLinkCount > 0) return "direct_links" as const;
          const primaryVersion = await tx.query.DocumentVersion.findFirst({
            columns: { type: true, contentType: true, originalFileName: true },
            where: { documentId, isPrimary: true },
            orderBy: { versionNumber: "desc" },
          });
          if (
            !primaryVersion ||
            !isSupportedAgreementFile({
              type: primaryVersion.type,
              contentType: primaryVersion.contentType,
              fileName: primaryVersion.originalFileName,
            })
          ) {
            return "unsupported" as const;
          }
          await tx
            .update(document)
            .set({ isAgreement: true })
            .where(eq(document.id, documentId));
          return "ok" as const;
        });
        if (flagged === "direct_links") {
          return {
            success: false,
            error:
              "Remove direct links to this document before marking it as an agreement",
          };
        }
        if (flagged === "missing") {
          return { success: false, error: "Document not found" };
        }
        if (flagged !== "ok") {
          return {
            success: false,
            error: (await serverMsgTranslator())(
              AGREEMENT_FILE_TYPE_ERROR_MESSAGE,
            ),
          };
        }
        agreementHandledInTx = true;
      }
    } else if (documentRow.isAgreement) {
      // Unflagging is as sensitive as flagging: same permission, and legal
      // records with acceptance history must keep their designation.
      if (!isAdmin(context.role)) {
        return {
          success: false,
          error:
            "You do not have permission to stop treating this document as an agreement.",
        };
      }
      const { withAgreementAcceptanceFlags } =
        await import("@/features/agreements/server/agreementGuard");
      const unflagged = await db.transaction(async (tx) => {
        const [lockedDoc] = await tx
          .select({ id: document.id })
          .from(document)
          .where(
            and(
              eq(document.id, documentId),
              eq(document.organizationId, finalOrganizationId),
              eq(document.status, "active"),
            ),
          )
          .for("update");
        if (!lockedDoc) return "missing" as const;
        const [linkCount, presetCount] = await Promise.all([
          tx.$count(Link, eq(Link.agreementDocumentId, documentId)),
          tx.$count(LinkPreset, eq(LinkPreset.agreementDocumentId, documentId)),
        ]);
        if (linkCount > 0 || presetCount > 0) return "referenced" as const;
        const [flagged] = await withAgreementAcceptanceFlags(tx, [
          { id: documentId, isAgreement: true },
        ]);
        if (flagged?.hasAcceptances) return "has_acceptances" as const;
        await tx
          .update(document)
          .set({ isAgreement: false })
          .where(eq(document.id, documentId));
        return "ok" as const;
      });
      if (unflagged === "missing") {
        return { success: false, error: "Document not found" };
      }
      if (unflagged === "referenced") {
        return {
          success: false,
          error:
            "Cannot stop treating this document as an agreement while links or presets still reference it.",
        };
      }
      if (unflagged === "has_acceptances") {
        return {
          success: false,
          error:
            "Cannot stop treating this document as an agreement while it has acceptance history. These records must be retained.",
        };
      }
      agreementHandledInTx = true;
    }
    if (!agreementHandledInTx) updateFields["isAgreement"] = isAgreement;
  }

  // Main write under the row lock with a locked re-read: the effective
  // downloadOnly flag derives from the primary version's CURRENT profile,
  // and a concurrent settings change must not be overwritten by stale fields.
  const mainTx = await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({
        type: document.type,
        contentType: document.contentType,
        fileSize: document.fileSize,
        downloadOnly: document.downloadOnly,
        downloadOnlyIntent: document.downloadOnlyIntent,
        viewOrientation: document.viewOrientation,
        isAgreement: document.isAgreement,
      })
      .from(document)
      .where(
        and(
          eq(document.id, documentId),
          eq(document.organizationId, finalOrganizationId),
          eq(document.status, "active"),
        ),
      )
      .for("update")
      .limit(1);
    if (!locked) return null;
    const lockedNextDownloadOnly =
      downloadOnly !== undefined
        ? isEffectiveDownloadOnly({
            downloadOnly,
            type: locked.type,
            contentType: locked.contentType,
            fileSize: locked.fileSize,
          })
        : undefined;
    const fields: Record<string, unknown> = { ...updateFields };
    if (downloadOnly !== undefined) {
      // Intent drives later version-add/restore; the effective flag also
      // follows the current primary version's file profile.
      fields["downloadOnlyIntent"] = downloadOnly;
      fields["downloadOnly"] = lockedNextDownloadOnly;
    }
    if (viewOrientation !== undefined) {
      fields["viewOrientation"] = viewOrientation;
    }
    await tx.update(document).set(fields).where(eq(document.id, documentId));
    // Emit inside the mutation tx (viewer payloads embed these fields):
    // post-commit emits here were swallowed on failure and lost forever.
    const changedInTx =
      (downloadOnly !== undefined &&
        (downloadOnly !== locked.downloadOnlyIntent ||
          lockedNextDownloadOnly !== locked.downloadOnly)) ||
      (viewOrientation !== undefined &&
        viewOrientation !== locked.viewOrientation) ||
      (isAgreement !== undefined && isAgreement !== locked.isAgreement);
    if (changedInTx) {
      const sharedPlacement = await tx.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.documentId, documentId),
              eq(t.organizationId, finalOrganizationId),
              eq(t.status, "active"),
              ne(t.spaceType, "PERSONAL"),
            ),
        },
      });
      if (sharedPlacement) {
        await emitWebhook({
          tx,
          organizationId: finalOrganizationId,
          operation: { object: "document", action: "updated" },
          record: {
            organization_id: finalOrganizationId,
            document: { id: documentId, name: documentRow.name },
          },
          userId: context.user.id,
        });
      }
    }
    return { locked, lockedNextDownloadOnly };
  });
  if (!mainTx) {
    return {
      success: false,
      error: "Document not found or access denied",
    };
  }
  const lockedRow = mainTx.locked;
  const nextDownloadOnly = mainTx.lockedNextDownloadOnly;

  const settingsChanged =
    (downloadOnly !== undefined &&
      (downloadOnly !== lockedRow.downloadOnlyIntent ||
        nextDownloadOnly !== lockedRow.downloadOnly)) ||
    (viewOrientation !== undefined &&
      viewOrientation !== lockedRow.viewOrientation) ||
    (isAgreement !== undefined && isAgreement !== lockedRow.isAgreement);

  if (settingsChanged) {
    const changes: Record<string, unknown> = {};
    if (
      downloadOnly !== undefined &&
      (downloadOnly !== lockedRow.downloadOnlyIntent ||
        nextDownloadOnly !== lockedRow.downloadOnly)
    ) {
      changes["downloadOnly"] = {
        previous: lockedRow.downloadOnly,
        current: nextDownloadOnly,
      };
    }
    if (
      viewOrientation !== undefined &&
      viewOrientation !== lockedRow.viewOrientation
    ) {
      changes["viewOrientation"] = {
        previous: lockedRow.viewOrientation,
        current: viewOrientation,
      };
    }
    if (isAgreement !== undefined && isAgreement !== lockedRow.isAgreement) {
      changes["isAgreement"] = {
        previous: lockedRow.isAgreement,
        current: isAgreement,
      };
    }
    const roomIds = await dataroomIdsForDocument(
      documentId,
      finalOrganizationId,
    );
    const auditCtx = {
      organizationId: finalOrganizationId,
      user: context.user,
      document: { id: documentId, name: documentRow.name },
      changes,
    };
    if (roomIds.length === 0) {
      auditDocSettingsUpdated({ ...auditCtx, dataRoomId: "" });
    } else {
      for (const dataRoomId of roomIds) {
        auditDocSettingsUpdated({ ...auditCtx, dataRoomId });
      }
    }
  }

  // Viewer payloads embed downloadOnly/viewOrientation/isAgreement. The
  // document.updated webhook emitted inside mainTx above.
  if (settingsChanged) revalidateOrgLinkData(finalOrganizationId);

  return {
    success: true,
    data: undefined,
  };
}

export const updateDocSettings = withActionAuthAndOrg(
  updateDocSettingsHandler,
  { minRole: "member", schema: updateDocSettingsSchema },
);

export const rerunDocumentProcessing = withActionAuthAndOrg<
  RerunDocProcessingOptions,
  void
>(
  async (
    context: OrgActionContext,
    params: RerunDocProcessingOptions,
  ): Promise<ActionOutcome<void>> => {
    const parsed = rerunDocProcessingSchema.safeParse(params);
    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const { versionId } = parsed.data;
    const organizationId = context.organization.id;

    const version = await db.query.DocumentVersion.findFirst({
      columns: {
        id: true,
        type: true,
        contentType: true,
        fileSize: true,
        processingStatus: true,
        processingAttempts: true,
      },
      where: { id: versionId },
      with: {
        document: {
          columns: { id: true, status: true, organizationId: true },
        },
      },
    });

    if (
      !version ||
      version.document.organizationId !== organizationId ||
      version.document.status !== "active"
    ) {
      return {
        success: false,
        error: "Version not found or you don't have access",
      };
    }

    await assertDocumentAccess(organizationId, version.document.id, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });

    // Atomic claim: under the row lock, only the caller that flips
    // FAILED -> PENDING queues a task. Concurrent retries re-read PENDING
    // under the lock and bail, so no duplicate triggers.
    const claim = await db.transaction(async (tx) => {
      const [fresh] = await tx
        .select({
          processingStatus: DocumentVersion.processingStatus,
          processingAttempts: DocumentVersion.processingAttempts,
          updatedAt: DocumentVersion.updatedAt,
        })
        .from(DocumentVersion)
        .where(eq(DocumentVersion.id, versionId))
        .for("update")
        .limit(1);
      if (!fresh) return "missing" as const;
      if (fresh.processingStatus === "COMPLETED") return "completed" as const;
      const stale =
        fresh.processingStatus === "PROCESSING" &&
        fresh.updatedAt < new Date(Date.now() - PROCESSING_LEASE_MS);
      if (fresh.processingStatus !== "FAILED" && !stale) {
        return "processing" as const;
      }
      if (fresh.processingAttempts >= MAX_PROCESSING_ATTEMPTS) {
        return "exhausted" as const;
      }
      await tx
        .update(DocumentVersion)
        .set({
          processingStatus: "PENDING",
          processingError: null,
          updatedAt: new Date(),
        })
        .where(eq(DocumentVersion.id, versionId));
      return "claimed" as const;
    });
    if (claim !== "claimed") {
      return {
        success: false,
        error:
          claim === "completed"
            ? "This version is already processed"
            : claim === "exhausted"
              ? "This version failed permanently and cannot be processed again"
              : claim === "missing"
                ? "Version not found or you don't have access"
                : "This version is already being processed",
      };
    }

    const { type, contentType } = version;

    // Shared type→task dispatcher (also used by createDocument / addDocumentVersion).
    const {
      markVersionQueuingFailed,
      queueVersionProcessing,
      resolveProcessingTaskId,
    } =
      await import("@/features/documents/server/versions/queueVersionProcessing");

    const task = await resolveProcessingTaskId({
      versionId,
      type,
      contentType,
      fileSize: version.fileSize,
    });

    if (!task) {
      // The claim above flipped FAILED -> PENDING; revert so the row is
      // not stuck showing processing for a type that never queues.
      await markVersionQueuingFailed(
        versionId,
        new Error("This document type doesn't require processing"),
      );
      return {
        success: false,
        error: "This document type doesn't require processing",
      };
    }

    const queued = await queueVersionProcessing({
      versionId,
      type,
      contentType,
      fileSize: version.fileSize,
    });

    if (!queued) {
      await markVersionQueuingFailed(
        versionId,
        new Error("Failed to queue processing"),
      );
      return {
        success: false,
        error: "Failed to queue processing. Please try again.",
      };
    }

    // The queued task claims the row and spends one attempt of the auto-retry budget: resetting the
    // counter here would break the completion write, which matches on the claimed attempt.
    return { success: true, data: undefined };
  },
  { minRole: "member" },
);
