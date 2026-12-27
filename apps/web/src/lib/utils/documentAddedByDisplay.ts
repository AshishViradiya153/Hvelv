export type DocumentListOwnerUser = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
};

export type DocListUploadedByViewer = { id: string; email: string };

export type SourceLinkRef = {
  id: string;
  name: string | null;
  linkType: string;
};

export type DocumentAddedByRow = {
  owner: DocumentListOwnerUser | null;
  uploadedByViewer?: DocListUploadedByViewer | null | undefined;
  sourceLink?: SourceLinkRef | null | undefined;
};

export function docAddedByProps(doc: DocumentAddedByRow): {
  viewerName: string | null;
  viewerEmail: string;
  image: string | null;
  actorType?: "VIEWER" | undefined;
  viewerId?: string | null | undefined;
} {
  if (doc.uploadedByViewer?.email) {
    return {
      viewerName: null,
      viewerEmail: doc.uploadedByViewer.email,
      image: null,
      actorType: "VIEWER",
      viewerId: doc.uploadedByViewer.id,
    };
  }
  if (doc.owner) {
    return {
      viewerName: doc.owner.name,
      viewerEmail: doc.owner.email,
      image: doc.owner.image,
    };
  }
  return {
    viewerName: null,
    viewerEmail: "",
    image: null,
  };
}

export function docAddedBySortKey(doc: DocumentAddedByRow): string {
  const p = docAddedByProps(doc);
  return (p.viewerName || p.viewerEmail || "").toLowerCase();
}
