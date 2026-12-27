import "server-only";

import { type DocumentStorageType } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { isAdmin } from "@/features/auth/shared/roles";
import { actionRoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import {
  createDocument as persistDocument,
  type DocumentInput,
} from "@/features/documents/server/create/createDocument";
import { resolveUploadLibraryVisible } from "@/features/documents/server/placement/resolveUploadLibraryVisible";
import { tagBelongsToOrg } from "@/features/tags/server/tagBelongsToOrg";
import { ApiError, fromZodError } from "@/lib/api/errors";
import { isExternalDocumentType } from "@/lib/constants/fileTypes";
import { targetFromMetadata } from "@/lib/storage/storageTarget";
import { forgetTusTargets, readTusTargets } from "@/lib/storage/tusSize";
import { keyOrgMatches } from "@/lib/utils/awsRegion";

import { createDocSchema, type DocCreateOptions } from "./docShared";

/** Bucket the TUS finish stamped for this key; wins over re-deriving from
 *  current org config after a BYO rotation between finish and finalize. */
export async function stampedTargetForKey(key: string | null | undefined) {
  if (!key) return undefined;
  try {
    const stamped = (await readTusTargets([key])).get(key);
    return stamped ? targetFromMetadata({ storageTarget: stamped }) : undefined;
  } catch {
    return undefined;
  }
}

export const createDocument = withActionAuthAndOrg<
  DocCreateOptions,
  { id: string; name: string; parentId: string | null }
>(
  async (
    context: OrgActionContext,
    params: DocCreateOptions,
  ): Promise<
    ActionOutcome<{ id: string; name: string; parentId: string | null }>
  > => {
    const {
      name,
      key,
      externalUri,
      contentType,
      fileSize,
      numPages,
      sheetNames,
      type,
      destinationFolderId,
      relativePath,
      dataRoomId,
      roomTargetFolderId: roomTargetFolderIdParam,
      tagId,
      organizationId,
      isRoomRootUpload = false,
      libraryVisible,
      isAgreement = false,
      space = "library",
    } = params;

    const isPersonal = space === "personal";
    if (isPersonal && dataRoomId) {
      return {
        success: false,
        error: "Personal documents cannot also be placed in a data room",
      };
    }
    if (isAgreement) {
      // Agreements are org legal records: the same permission the flag,
      // version, and archive paths require, and never personal placements
      // (member-removal purge would destroy them outside the retention flow).
      if (isPersonal) {
        return {
          success: false,
          error: "Agreements cannot be created in your personal space",
        };
      }
      if (!isAdmin(context.role)) {
        return {
          success: false,
          error:
            "You do not have permission to create agreements. Ask an admin to grant Agreements access.",
        };
      }
    }

    const finalTagId = tagId?.trim() || undefined;

    const validationResult = createDocSchema.safeParse({
      name,
      key,
      externalUri,
      contentType,
      fileSize,
      numPages,
      sheetNames,
      type,
      destinationFolderId,
      relativePath,
      dataRoomId,
      roomTargetFolderId: roomTargetFolderIdParam,
      tagId: finalTagId,
      organizationId,
      isAgreement,
      isRoomRootUpload,
      libraryVisible,
      space,
    });

    if (!validationResult.success) {
      const zodErrorResponse = fromZodError(validationResult.error);
      return {
        success: false,
        error: zodErrorResponse.error.message,
      };
    }

    const finalOrganizationId = context.organization.id;

    if (key) {
      if (!keyOrgMatches(finalOrganizationId, key)) {
        return {
          success: false,
          error: "Invalid upload key for this organization",
        };
      }
    }
    // a restricted member must not drop documents into a teammate's folder.
    if (destinationFolderId && !dataRoomId && !isPersonal) {
      try {
        const { assertUploadFolderInOrg } =
          await import("@/lib/api/handlers/documents/uploadValidation");
        await assertUploadFolderInOrg(finalOrganizationId, destinationFolderId);
      } catch (error) {
        return {
          success: false,
          error: error instanceof ApiError ? error.message : "Folder not found",
        };
      }
    }

    if (
      finalTagId &&
      !(await tagBelongsToOrg(finalOrganizationId, finalTagId))
    ) {
      return {
        success: false,
        error: "Tag is invalid for this organization",
      };
    }

    // Fail before the S3 object is orphaned on an ownership error, and resolve
    const resolvedLibraryVisible = isPersonal
      ? false
      : await resolveUploadLibraryVisible(
          dataRoomId,
          finalOrganizationId,
          libraryVisible,
          actionRoomActor(context),
        );
    if (resolvedLibraryVisible === null) {
      return {
        success: false,
        error: "Dataroom not found or you don't have access",
      };
    }

    if (type === "notion" && externalUri) {
      const { validateNotionUrl } =
        await import("@/lib/notion/validateNotionUrl");
      const validation = await validateNotionUrl(externalUri);

      if (!validation.success) {
        return {
          success: false,
          error:
            validation.error || "This Notion page isn't publicly available",
        };
      }
    }

    if (type === "link") {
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
    const storageType: DocumentStorageType = isExternalDocumentType(type)
      ? "EXTERNAL"
      : "S3_PATH";

    const documentInput: DocumentInput = {
      name,
      key: key || undefined,
      externalUri: externalUri || undefined,
      storageType,
      contentType: contentType || null,
      fileSize: fileSize ?? null,
      numPages: validationResult.data.numPages,
      type: type || undefined,
    };

    const useRoomFolder =
      Boolean(dataRoomId) && roomTargetFolderIdParam !== undefined;

    let document;
    const stampedTarget = await stampedTargetForKey(key);
    try {
      document = await persistDocument({
        documentInput,
        storageTarget: stampedTarget,
        sheetNames: sheetNames || [],
        organizationId: finalOrganizationId,
        ownerId: context.user.id,
        actorUserId: context.user.id,
        roomActor: actionRoomActor(context),
        destinationFolderId: useRoomFolder
          ? null
          : (destinationFolderId ?? null),
        relativePath: useRoomFolder ? null : (relativePath ?? null),
        dataRoomId: isPersonal ? null : dataRoomId || null,
        personalOwnerId: isPersonal ? context.user.id : null,
        roomTargetFolderId: useRoomFolder
          ? (roomTargetFolderIdParam ?? null)
          : undefined,
        isRoomRootUpload: useRoomFolder
          ? (roomTargetFolderIdParam ?? null) === null
          : isRoomRootUpload || false,
        libraryVisible: resolvedLibraryVisible,
        isAgreement: isAgreement || false,
        tagIds: finalTagId ? [finalTagId] : undefined,
        auditActor: dataRoomId ? context.user : undefined,
      });
    } catch (error) {
      // The file was already uploaded to S3; remove it so a failed DB write
      // doesn't leave an orphaned object.
      const { deleteOrphanUpload } =
        await import("@/lib/storage/deleteOrphanUpload");
      await deleteOrphanUpload({
        organizationId: finalOrganizationId,
        key,
        label: "document create",
        target: stampedTarget,
      });
      if (key) await forgetTusTargets([key]);
      throw error;
    }

    if (key) await forgetTusTargets([key]);

    return {
      success: true,
      data: {
        id: document.id,
        name: document.name,
        parentId: document.parentId ?? null,
      },
    };
  },
  { minRole: "member", personalExempt: true },
);
