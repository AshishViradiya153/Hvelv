import "server-only";

import { eq, inArray, sql, type DbOrTx } from "@hvelv/db";
import { AgreementResponse, View } from "@hvelv/db/schema";

type TrashGuardDoc = { name: string; isAgreement: boolean };
type DeleteGuardDoc = TrashGuardDoc & {
  isArchived: boolean;
  hasAcceptances?: boolean | undefined;
};

/** Annotate docs with acceptance presence so permanent deletes can refuse archived agreements
 * that still carry acceptances (else the FK aborts the tx with a generic error). */
export async function withAgreementAcceptanceFlags<
  T extends { id: string; isAgreement: boolean },
>(client: DbOrTx, docs: T[]): Promise<Array<T & { hasAcceptances: boolean }>> {
  const agreementIds = docs
    .filter((doc) => doc.isAgreement)
    .map((doc) => doc.id);
  if (agreementIds.length === 0) {
    return docs.map((doc) => ({ ...doc, hasAcceptances: false }));
  }
  const rows = await client
    .selectDistinct({ documentId: AgreementResponse.documentId })
    .from(AgreementResponse)
    .where(inArray(AgreementResponse.documentId, agreementIds));
  const withAcceptances = new Set(rows.map((row) => row.documentId));
  return docs.map((doc) => ({
    ...doc,
    hasAcceptances: withAcceptances.has(doc.id),
  }));
}

/** Content docs whose views carry acceptances: deleting such a doc cascades
 * its views and would silently destroy retained compliance records. */
export async function documentIdsWithViewAcceptances(
  client: DbOrTx,
  documentIds: string[],
): Promise<Set<string>> {
  if (documentIds.length === 0) return new Set();
  const rows = await client
    .selectDistinct({ documentId: View.documentId })
    .from(AgreementResponse)
    .innerJoin(View, eq(AgreementResponse.viewId, View.id))
    .where(inArray(View.documentId, documentIds));
  return new Set(
    rows.map((r) => r.documentId).filter((id): id is string => Boolean(id)),
  );
}

export async function roomHasAgreementAcceptances(
  client: DbOrTx,
  dataRoomId: string,
): Promise<boolean> {
  const rows = await client
    .select({ one: sql`1` })
    .from(AgreementResponse)
    .innerJoin(View, eq(AgreementResponse.viewId, View.id))
    .where(eq(View.dataRoomId, dataRoomId))
    .limit(1);
  return rows.length > 0;
}

export function agreementRetentionError(names: string[]): string {
  return `Cannot delete documents with agreement acceptance history. These records must be retained. Affected: ${names.join(", ")}`;
}

export function agreementTrashError(docs: TrashGuardDoc[]): string | null {
  const names = docs.filter((doc) => doc.isAgreement).map((doc) => doc.name);
  if (names.length === 0) return null;
  return `Cannot move agreements to trash. Please archive them from the Agreements section first. Affected: ${names.join(", ")}`;
}

export function agreementDeleteError(docs: DeleteGuardDoc[]): string | null {
  const unarchived = docs
    .filter((doc) => doc.isAgreement && !doc.isArchived)
    .map((doc) => doc.name);
  if (unarchived.length > 0) {
    return `Cannot delete agreements that are not archived. Please archive them from the Agreements section first. Affected: ${unarchived.join(", ")}`;
  }
  const retained = docs
    .filter((doc) => doc.isAgreement && doc.hasAcceptances)
    .map((doc) => doc.name);
  if (retained.length > 0) {
    return `Cannot delete agreements with acceptance history. These records must be retained. Affected: ${retained.join(", ")}`;
  }
  return null;
}
