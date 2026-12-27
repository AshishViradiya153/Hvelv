import "server-only";

import { and, eq, type DbOrTx } from "@hvelv/db";
import { AgreementResponse, DocumentVersion } from "@hvelv/db/schema";

import type {
  AgreementAcceptanceMetadata,
  InsertedAgreementAcceptance,
} from "@/features/viewer/server/utils/tokens/agreementAcceptance";
import { ApiError } from "@/lib/api/errors";
import { emitWebhook } from "@/lib/webhooks/emit";

/** Records an acceptance in-tx (lock-check, insert, replay-bind); webhook in-tx unless deferred. */
export async function recordAgreementAcceptanceRecord(args: {
  tx: DbOrTx;
  viewId: string;
  organizationId: string | null;
  agreementDocumentId: string | null;
  acceptance: AgreementAcceptanceMetadata;
  alreadyRecordedOnRoot?: boolean | undefined;
  emitWebhookNow: boolean;
}): Promise<InsertedAgreementAcceptance | null> {
  const { tx, viewId, organizationId, agreementDocumentId, acceptance } = args;
  if (!agreementDocumentId) return null;
  // Re-check primary inside the tx: a version swap between gate verify
  // and this insert must not record consent against a superseded version.
  const [stillPrimary] = await tx
    .select({ id: DocumentVersion.id })
    .from(DocumentVersion)
    .where(
      and(
        eq(DocumentVersion.id, acceptance.documentVersionId),
        eq(DocumentVersion.isPrimary, true),
      ),
    )
    .for("update")
    .limit(1);
  if (!stillPrimary) {
    throw new ApiError({
      code: "conflict",
      message:
        "Agreement updated. Please review and accept the current version.",
    });
  }
  if (args.alreadyRecordedOnRoot) return null;
  const [agreementResponse] = await tx
    .insert(AgreementResponse)
    .values({
      viewId,
      jti: acceptance.jti,
      documentId: agreementDocumentId,
      documentVersionId: acceptance.documentVersionId,
      acceptedAt: new Date(acceptance.acceptedAt * 1000),
      viewerEmail: acceptance.viewerEmail,
      viewerName: acceptance.viewerName,
    })
    .onConflictDoNothing()
    .returning({ id: AgreementResponse.id });
  if (agreementResponse) {
    if (args.emitWebhookNow && organizationId) {
      await emitWebhook({
        tx,
        organizationId,
        operation: { object: "agreement", action: "accepted" },
        record: {
          organization_id: organizationId,
          agreement: {
            id: agreementDocumentId,
            document_id: agreementDocumentId,
          },
          viewer: {
            email: acceptance.viewerEmail,
            name: acceptance.viewerName,
          },
          view: { id: viewId },
        },
      });
    }
    return { id: agreementResponse.id, ...acceptance };
  }
  // Replay of the same acceptance cookie: bind the existing jti row.
  const existing = await tx.query.AgreementResponse.findFirst({
    columns: { id: true },
    where: { jti: acceptance.jti },
  });
  return existing ? { id: existing.id, ...acceptance, replayed: true } : null;
}
