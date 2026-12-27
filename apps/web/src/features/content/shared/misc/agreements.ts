export interface Agreement {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  isArchived: boolean;
  /** Primary version processing state; FAILED here explains a dead gated link. */
  primaryProcessingStatus: string | null;
  document: {
    id: string;
    name: string;
    type: string | null;
    contentType: string | null;
  } | null;
  _count: {
    links: number;
  };
}

/** The light row a picker needs: the document itself, plus its flags. */
export interface AgreementOption {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  isArchived: boolean;
  type: string | null;
  contentType: string | null;
}

export interface Agreements {
  agreements: Agreement[];
  total: number;
  pageCount: number;
  servedPage: number;
}

/** Every agreement: a handful of templates per org, cached whole. */
export interface AgreementOptions {
  agreements: AgreementOption[];
}

/** A full rows' fields that pickers need, so both shapes merge by id. */
export function agreementToOption(agreement: Agreement): AgreementOption {
  return {
    id: agreement.id,
    name: agreement.name,
    createdAt: String(agreement.createdAt),
    updatedAt: String(agreement.updatedAt),
    isArchived: agreement.isArchived,
    type: agreement.document?.type ?? null,
    contentType: agreement.document?.contentType ?? null,
  };
}

export function mergeAgreementsIncluded<TRow extends { id: string }>(
  baseAgreements: TRow[],
  includedAgreements: TRow[],
  includeAgreementIds?: string[],
): TRow[] {
  if (!includeAgreementIds?.length || includedAgreements.length === 0) {
    return baseAgreements;
  }

  const agreementMap = new Map(
    baseAgreements.map((agreement) => [agreement.id, agreement]),
  );
  for (const agreement of includedAgreements) {
    agreementMap.set(agreement.id, agreement);
  }
  return Array.from(agreementMap.values());
}
