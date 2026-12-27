export interface ReportProof {
  linkId: string;
  viewId: string;
  organizationId?: string | undefined;
}

export function isReportViewAuthorized(
  proof: ReportProof | null,
  linkId: string,
  viewId: string | undefined,
): proof is ReportProof {
  return Boolean(
    viewId && proof && proof.linkId === linkId && proof.viewId === viewId,
  );
}

export function isReportOrgAuthorized(
  proof: ReportProof | null,
  organizationId: string,
): boolean {
  return proof !== null && proof.organizationId === organizationId;
}
