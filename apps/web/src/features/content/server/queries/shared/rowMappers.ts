import "server-only";

import type {
  DocListUploadedByViewer,
  DocumentListOwnerUser,
  SourceLinkRef,
} from "@/lib/utils/documentAddedByDisplay";

export type OwnerFields = {
  ownerId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  ownerImage: string | null;
};

export type ViewerFields = {
  viewerId: string | null;
  viewerEmail: string | null;
};

export type SourceLinkFields = {
  sourceLinkId: string | null;
  sourceLinkName: string | null;
  sourceLinkType: string | null;
};

export function mapOwner(row: OwnerFields): DocumentListOwnerUser | null {
  if (!row.ownerId || !row.ownerEmail) return null;
  return {
    id: row.ownerId,
    name: row.ownerName,
    email: row.ownerEmail,
    image: row.ownerImage,
  };
}

export function mapUploadedByViewer(
  row: ViewerFields,
): DocListUploadedByViewer | null {
  if (!row.viewerId || !row.viewerEmail) return null;
  return { id: row.viewerId, email: row.viewerEmail };
}

export function mapSourceLink(row: SourceLinkFields): SourceLinkRef | null {
  if (!row.sourceLinkId || !row.sourceLinkType) return null;
  return {
    id: row.sourceLinkId,
    name: row.sourceLinkName,
    linkType: row.sourceLinkType,
  };
}
