import "server-only";

import { db } from "@hvelv/db";

import { type ApiActor } from "@/features/auth/server/api-key/actor";
import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { assertFeatureAllowed } from "@/features/billing/server/assertPlanLimit";
import { dataroomIdsForDocument } from "@/features/documents/server/placement/roomPlacements";
import { addDocumentVersionCore } from "@/features/documents/server/versions/addDocumentVersion";
import { renameDocumentVersion } from "@/features/documents/server/versions/renameDocumentVersion";
import { restoreDocumentVersion } from "@/features/documents/server/versions/restoreDocumentVersion";
import { emitRestoreEffects } from "@/features/documents/server/versions/restoreEffects";
import { validateVersionSameCategory } from "@/features/documents/shared/versions/versionUploadRules";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError, fromZodError, publicErrorMessage } from "@/lib/api/errors";
import { auditVersionUploaded } from "@/lib/audit/dataroomAdminAudit";
import { isExternalDocumentType } from "@/lib/constants/fileTypes";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { forgetTusTargets } from "@/lib/storage/tusSize";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";

import { stampedTargetForKey } from "./docCreate";
import {
  addDocVersionSchema,
  renameVersionSchema,
  restoreVersionSchema,
  type DocVersionOptions,
  type RenameVersionOptions,
  type RestoreVersionData,
  type RestoreVersionOptions,
} from "./docShared";

async function executeAddDocVersion(
  context: OrgActionContext,
  params: DocVersionOptions,
): Promise<
  ActionOutcome<{ id: string; versionNumber: number; isAgreement: boolean }>
> {
  const {
    documentId,
    organizationId,
    key,
    externalUri,
    type: providedType,
    contentType,
    fileSize,
    numPages,
    sheetNames,
    versionName,
    originalFileName,
  } = params;

  const validationResult = addDocVersionSchema.safeParse({
    documentId,
    organizationId,
    key,
    externalUri,
    type: providedType,
    contentType,
    fileSize,
    numPages,
    sheetNames,
    versionName,
    originalFileName,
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

  if (key) {
    if (!keyOrgMatches(finalOrganizationId, key)) {
      return {
        success: false,
        error: "Invalid upload key for this organization",
      };
    }
  }

  const documentRow = await db.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      isAgreement: true,
      contentType: true,
      type: true,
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
      error: "Document not found or you don't have access",
    };
  }

  // External docs (notion/link) only accept versions of the same type.
  if (
    isExternalDocumentType(providedType) ||
    isExternalDocumentType(documentRow.type)
  ) {
    if (providedType !== documentRow.type) {
      return {
        success: false,
        error: "New version must match the original document type.",
      };
    }
  }

  const stampedTarget = await stampedTargetForKey(key);

  // Same-category parity with v1: replacing across viewer families (pdf→video)
  // orphans pages/analytics. Compare against the server-resolved MIME, not
  // the raw browser claim ("" / octet-stream would fail every valid upload).
  const resolvedContentType = resolveUploadContentType({
    declaredType: contentType,
    fileName: originalFileName ?? null,
  });
  const categoryCheck = validateVersionSameCategory(
    { contentType: documentRow.contentType },
    resolvedContentType,
    await serverMsgTranslator(),
  );
  if (!categoryCheck.ok) {
    const { deleteOrphanUpload } =
      await import("@/lib/storage/deleteOrphanUpload");
    await deleteOrphanUpload({
      organizationId: finalOrganizationId,
      key,
      label: "version upload",
      target: stampedTarget,
    });
    if (key) await forgetTusTargets([key]);
    return { success: false, error: categoryCheck.message };
  }

  if (providedType === "notion" && externalUri) {
    const { validateNotionUrl } =
      await import("@/lib/notion/validateNotionUrl");
    const validation = await validateNotionUrl(externalUri);

    if (!validation.success) {
      return {
        success: false,
        error: validation.error || "This Notion page isn't publicly available",
      };
    }
  }

  if (providedType === "link") {
    if (!externalUri) {
      return {
        success: false,
        error: "Link URL is required for Link documents",
      };
    }
    const { validateLinkUrl } = await import("@/lib/link/validateLinkUrl");
    const validation = validateLinkUrl(externalUri);
    if (!validation.success) {
      return { success: false, error: validation.error };
    }
  }

  let result;
  try {
    result = await addDocumentVersionCore({
      documentId,
      organizationId: finalOrganizationId,
      createdById: context.user.id,
      key,
      storageTarget: stampedTarget,
      externalUri,
      type: providedType,
      contentType,
      fileSize,
      numPages,
      sheetNames,
      versionName,
      originalFileName,
      makePrimary: true,
      actorRole: context.role,
    });
  } catch (error) {
    // The new version's file was already uploaded to S3; remove it so a failed
    // DB write (e.g. concurrent document deletion) doesn't leave an orphan.
    const { deleteOrphanUpload } =
      await import("@/lib/storage/deleteOrphanUpload");
    await deleteOrphanUpload({
      organizationId: finalOrganizationId,
      key,
      label: "add version",
      target: stampedTarget,
    });
    if (key) await forgetTusTargets([key]);
    return {
      success: false,
      error: publicErrorMessage(
        error,
        "Failed to add version",
        "doc:add-version",
      ),
    };
  }

  if (key) await forgetTusTargets([key]);

  const versionRoomIds = await dataroomIdsForDocument(
    documentId,
    finalOrganizationId,
  );
  if (versionRoomIds.length === 0) {
    auditVersionUploaded({
      organizationId: finalOrganizationId,
      dataRoomId: "",
      user: context.user,
      document: { id: documentRow.id, name: documentRow.name },
      versionNumber: result.versionNumber,
    });
  } else {
    for (const dataRoomId of versionRoomIds) {
      auditVersionUploaded({
        organizationId: finalOrganizationId,
        dataRoomId,
        user: context.user,
        document: { id: documentRow.id, name: documentRow.name },
        versionNumber: result.versionNumber,
      });
    }
  }

  return {
    success: true,
    data: {
      id: result.id,
      versionNumber: result.versionNumber,
      isAgreement: result.isAgreement,
    },
  };
}

export const addDocVersion = withActionAuthAndOrg<
  DocVersionOptions,
  { id: string; versionNumber: number; isAgreement: boolean }
>(executeAddDocVersion, { minRole: "member" });

export const renameVersion = withActionAuthAndOrg<RenameVersionOptions, void>(
  async (
    context: OrgActionContext,
    params: RenameVersionOptions,
  ): Promise<ActionOutcome<void>> => {
    const { documentId, versionId, name, organizationId } = params;

    const parsed = renameVersionSchema.safeParse({
      documentId,
      versionId,
      organizationId,
      name,
    });

    if (!parsed.success) {
      const zodErrorResponse = fromZodError(parsed.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    // One canonical version rename lives in documents.service (access,
    // extension preservation, audit); this action is only the transport shell.
    const actor: ApiActor = {
      organizationId: finalOrganizationId,
      userId: context.user.id,
      role: context.organizationMember.role,
      scope: contentScopeForRole(context.role),
      dataroomIds: null,
      linkIds: null,
    };
    try {
      const renamed = await renameDocumentVersion(
        actor,
        parsed.data.documentId,
        parsed.data.versionId,
        parsed.data.name,
        context.user,
      );
      if (!renamed) {
        return {
          success: false,
          error: "Document not found or you don't have access",
        };
      }
    } catch (error) {
      if (error instanceof ApiError) {
        return { success: false, error: error.message, code: error.code };
      }
      throw error;
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "member" },
);

export const restoreVersion = withActionAuthAndOrg<
  RestoreVersionOptions,
  RestoreVersionData
>(
  async (
    context: OrgActionContext,
    params: RestoreVersionOptions,
  ): Promise<ActionOutcome<RestoreVersionData>> => {
    // Capability gate (library:restore_version) is enforced by the wrapper.

    const parsed = restoreVersionSchema.safeParse({
      documentId: params.documentId,
      versionId: params.versionId,
      organizationId: params.organizationId,
      expectedRowVersion: params.expectedRowVersion,
    });
    if (!parsed.success) {
      return {
        success: false,
        error: fromZodError(parsed.error).error.message,
      };
    }

    const finalOrganizationId = context.organization.id;
    await assertFeatureAllowed(
      finalOrganizationId,
      "versionRestore",
      "Version restore requires the Business plan. Upgrade to restore previous versions.",
    );
    await assertDocumentAccess(finalOrganizationId, params.documentId, {
      userId: context.user.id,
      scope: contentScopeForRole(context.role),
    });

    try {
      const result = await restoreDocumentVersion({
        organizationId: finalOrganizationId,
        documentId: params.documentId,
        versionId: params.versionId,
        actorId: context.user.id,
        reasonCode: "manual_restore",
        expectedRowVersion: parsed.data.expectedRowVersion,
        source: "dashboard",
      });

      const roomIds = result.noOp
        ? []
        : await emitRestoreEffects({
            organizationId: finalOrganizationId,
            actor: { kind: "user", user: context.user },
            result,
          });

      return {
        success: true,
        data: {
          operationId: result.operationId,
          previousVersionNumber: result.previousVersionNumber,
          targetVersionNumber: result.targetVersionNumber,
          noOp: result.noOp,
          affectedRoomIds: roomIds,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: publicErrorMessage(
          error,
          "Failed to restore version",
          "doc:restore-version",
        ),
      };
    }
  },
  { minRole: "admin" },
);
