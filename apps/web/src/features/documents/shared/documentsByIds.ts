/** The GET /api/documents/by-ids response. */
export interface DocumentsByIds {
  documents: Array<{
    id: string;
    name: string;
    contentType: string | null;
  }>;
}

const DOCUMENTS_BY_IDS_MAX = 100;

export function uniqueDocumentIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

export function chunkDocumentIds(
  ids: readonly string[],
  size = DOCUMENTS_BY_IDS_MAX,
): string[][] {
  const chunks: string[][] = [];
  for (let index = 0; index < ids.length; index += size) {
    chunks.push(ids.slice(index, index + size));
  }
  return chunks;
}

export function mergeDocumentPages(
  pages: ReadonlyArray<DocumentsByIds | undefined>,
  orderedIds: readonly string[],
): DocumentsByIds["documents"] {
  const byId = new Map<string, DocumentsByIds["documents"][number]>();
  for (const page of pages) {
    for (const document of page?.documents ?? []) {
      if (!byId.has(document.id)) byId.set(document.id, document);
    }
  }
  return orderedIds.flatMap((id) => {
    const document = byId.get(id);
    return document ? [document] : [];
  });
}
