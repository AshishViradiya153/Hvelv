export interface ItemsCount {
  folders?:
    | Array<{
        id: string;
        name: string;
        documentsCount?: number | undefined;
        foldersCount?: number | undefined;
      }>
    | undefined;
  documents?: Array<{ id: string; name: string }> | undefined;
  sections?: Array<{ id: string; name: string }> | undefined;
  exports?: Array<{ id: string; name: string }> | undefined;
}

export function getItemsCount(items: ItemsCount) {
  const folders = items.folders || [];
  const documents = items.documents || [];
  const sections = items.sections || [];
  const exportItems = items.exports || [];
  const totalFolders = folders.length;
  const totalDocuments = documents.length;
  const totalSections = sections.length;
  const totalExports = exportItems.length;

  const totalItemsInFolders = folders.reduce(
    (sum, folder) =>
      sum + (folder.documentsCount || 0) + (folder.foldersCount || 0),
    0,
  );

  return {
    folders,
    documents,
    sections,
    exports: exportItems,
    totalFolders,
    totalDocuments,
    totalSections,
    totalExports,
    totalItemsInFolders,
  };
}
