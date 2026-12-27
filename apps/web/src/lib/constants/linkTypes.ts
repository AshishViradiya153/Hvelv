export const LINK_TYPE = {
  DOCUMENT_LINK: "DOCUMENT_LINK",
  DOCUMENT_PERSONAL_LINK: "DOCUMENT_PERSONAL_LINK",
  DATAROOM_LINK: "DATAROOM_LINK",
  FILE_REQUEST_LINK: "FILE_REQUEST_LINK",
} as const;

export type LinkTypeName = (typeof LINK_TYPE)[keyof typeof LINK_TYPE];

const LINK_TYPE_VALUES = new Set<string>(Object.values(LINK_TYPE));

export function isDataroomShareLink(link: {
  linkType?: string | null | undefined;
  dataRoomId?: string | null | undefined;
}): boolean {
  return link.linkType === LINK_TYPE.DATAROOM_LINK && Boolean(link.dataRoomId);
}

function isRetargetableType(linkType: string | null | undefined): boolean {
  return (
    linkType === LINK_TYPE.DOCUMENT_LINK ||
    linkType === LINK_TYPE.DOCUMENT_PERSONAL_LINK
  );
}

export function canRetargetDoc(link: {
  linkType?: string | null | undefined;
  documentId?: string | null | undefined;
}): boolean {
  return isRetargetableType(link.linkType) && Boolean(link.documentId);
}

export function parseLinkTypeFilterValues(
  values: string[],
): LinkTypeName[] | undefined {
  const parsed = values.filter((value): value is LinkTypeName =>
    LINK_TYPE_VALUES.has(value),
  );
  return parsed.length > 0 ? parsed : undefined;
}
