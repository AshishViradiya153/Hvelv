import "server-only";

import { and, eq, isNull, type DbOrTx } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import {
  AGREEMENT_FILE_TYPE_ERROR_MESSAGE,
  agreementPageReadinessError,
  isSupportedAgreementFile,
} from "@/features/agreements/shared";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

export type AgreementAttachmentAccess = {
  userId?: string | null | undefined;
  scope?: "ALL" | "SHARED" | undefined;
  requirePageReadiness?: boolean | undefined;
};

export async function assertAgreementAttachment(
  tx: DbOrTx,
  organizationId: string,
  agreementDocumentId: string,
  access?: AgreementAttachmentAccess | null,
): Promise<void> {
  const [agreement] = await tx
    .select({
      ownerId: document.ownerId,
      type: document.type,
      contentType: document.contentType,
      originalFileName: document.originalFileName,
    })
    .from(document)
    .where(
      and(
        eq(document.id, agreementDocumentId),
        eq(document.organizationId, organizationId),
        eq(document.status, "active"),
        eq(document.isAgreement, true),
        eq(document.isArchived, false),
        isNull(document.deletedAt),
      ),
    )
    .for("update");

  if (!agreement) {
    throw new ApiError({
      code: "not_found",
      message: "Agreement not found",
    });
  }

  if (access?.userId) {
    await assertDocumentAccess(organizationId, agreementDocumentId, {
      userId: access.userId,
      scope: access.scope ?? "SHARED",
      document: agreement,
      dbOrTx: tx,
    });
  }

  if (
    !isSupportedAgreementFile({
      type: agreement.type,
      contentType: agreement.contentType,
      fileName: agreement.originalFileName,
    })
  ) {
    throw new ApiError({
      code: "bad_request",
      message: (await serverMsgTranslator())(AGREEMENT_FILE_TYPE_ERROR_MESSAGE),
    });
  }

  if (access?.requirePageReadiness !== false) {
    const primaryVersion = await tx.query.DocumentVersion.findFirst({
      columns: {
        hasPages: true,
        pageCount: true,
        processingStatus: true,
        processingError: true,
      },
      where: { documentId: agreementDocumentId, isPrimary: true },
      orderBy: { versionNumber: "desc" },
    });
    const readinessError = agreementPageReadinessError(
      primaryVersion,
      await serverMsgTranslator(),
    );
    if (readinessError) {
      throw new ApiError({ code: "conflict", message: readinessError });
    }
  }
}
