import "server-only";

/** Columns both view loaders select from Link (document adds media flags). */
export const VIEW_LINK_BASE_COLUMNS = {
  id: true,
  name: true,
  linkType: true,
  documentId: true,
  dataRoomId: true,
  emailProtected: true,
  enableNotification: true,
  emailAuthenticated: true,
  password: true,
  isArchived: true,
  isActive: true,
  expiresAt: true,
  key: true,
  allowList: true,
  denyList: true,
  enableAllowList: true,
  enableDenyList: true,
  enableAgreement: true,
  agreementDocumentId: true,
  enableWatermark: true,
  watermarkConfigId: true,
  organizationId: true,
  domainId: true,
  groupId: true,
  audienceType: true,
} as const;

export const VIEW_LINK_DOMAIN_WITH = {
  columns: {
    id: true,
    archived: true,
    verified: true,
  },
} as const;

export const VIEW_LINK_DATAROOM_WITH = {
  columns: {
    isArchived: true,
  },
} as const;

export const VIEW_LINK_ORGANIZATION_WITH = {
  columns: {
    metadata: true,
    slug: true,
    name: true,
  },
} as const;

export const VIEW_LINK_GROUP_WITH = {
  columns: {
    allowForEveryone: true,
  },
} as const;

/** Agreement document + its primary version (newest wins deterministically). */
export const VIEW_LINK_AGREEMENT_WITH = {
  columns: {
    id: true,
    name: true,
    isAgreement: true,
    isArchived: true,
  },
  with: {
    DocumentVersions: {
      columns: { id: true },
      where: { isPrimary: true },
      orderBy: { versionNumber: "desc" },
      limit: 1,
    },
  },
} as const;

export const VIEW_LINK_CUSTOM_FIELDS_ORDER = {
  where: { disabled: false },
  orderBy: { orderIndex: "asc" },
} as const;

type AgreementVersionRow = {
  document_agreementDocumentId: {
    DocumentVersions: Array<{ id: string }>;
  } | null;
};

/** Agreement doc's primary version. */
export function agreementVersionIdOf(row: AgreementVersionRow): string | null {
  return row.document_agreementDocumentId?.DocumentVersions[0]?.id ?? null;
}
