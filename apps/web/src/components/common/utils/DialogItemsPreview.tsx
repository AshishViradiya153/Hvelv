"use client";

import { Plural, Trans } from "@lingui/react/macro";

import { Download, File, Folder, List } from "@hvelv/ui/components/icons";

import { getItemsCount } from "./itemsCount";

interface DialogItemsPreviewProps {
  items: {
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
  };
}

export function DialogItemsPreview({ items }: DialogItemsPreviewProps) {
  const {
    folders,
    documents,
    sections,
    exports: exportItems,
    totalFolders,
    totalDocuments,
    totalSections,
    totalExports,
  } = getItemsCount(items);

  return (
    <>
      {totalFolders > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-foreground text-sm font-medium">
            <Trans>Folders:</Trans>
          </div>
          <div className="space-y-1">
            {folders.slice(0, 5).map((folder) => (
              <div
                key={folder.id}
                className="text-muted-foreground flex items-center gap-2 text-sm"
              >
                <Folder className="h-4 w-4" />
                <span className="truncate">{folder.name}</span>
                {((folder.documentsCount || 0) > 0 ||
                  (folder.foldersCount || 0) > 0) && (
                  <span className="text-muted-foreground text-xs">
                    (
                    {(folder.documentsCount || 0) > 0 && (
                      <Plural
                        value={folder.documentsCount ?? 0}
                        one="# document"
                        other="# documents"
                      />
                    )}
                    {(folder.documentsCount || 0) > 0 &&
                      (folder.foldersCount || 0) > 0 && <>, </>}
                    {(folder.foldersCount || 0) > 0 && (
                      <Plural
                        value={folder.foldersCount ?? 0}
                        one="# folder"
                        other="# folders"
                      />
                    )}
                    )
                  </span>
                )}
              </div>
            ))}
            {folders.length > 5 && (
              <div className="text-muted-foreground text-xs">
                <Trans>
                  and{" "}
                  <Plural
                    value={folders.length - 5}
                    one="# more folder"
                    other="# more folders"
                  />
                </Trans>
              </div>
            )}
          </div>
        </div>
      )}

      {totalSections > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-foreground text-sm font-medium">
            <Trans>Sections:</Trans>
          </div>
          <div className="space-y-1">
            {sections.slice(0, 5).map((section) => (
              <div
                key={section.id}
                className="text-muted-foreground flex items-center gap-2 text-sm"
              >
                <List className="h-4 w-4" />
                <span className="truncate">{section.name}</span>
              </div>
            ))}
            {sections.length > 5 && (
              <div className="text-muted-foreground text-xs">
                <Trans>
                  and{" "}
                  <Plural
                    value={sections.length - 5}
                    one="# more section"
                    other="# more sections"
                  />
                </Trans>
              </div>
            )}
          </div>
        </div>
      )}

      {totalDocuments > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-foreground text-sm font-medium">
            <Trans>Documents:</Trans>
          </div>
          <div className="space-y-1">
            {documents.slice(0, 5).map((doc) => (
              <div
                key={doc.id}
                className="text-muted-foreground flex items-center gap-2 text-sm"
              >
                <File className="h-4 w-4" />
                <span className="truncate">{doc.name}</span>
              </div>
            ))}
            {documents.length > 5 && (
              <div className="text-muted-foreground text-xs">
                <Trans>
                  and{" "}
                  <Plural
                    value={documents.length - 5}
                    one="# more document"
                    other="# more documents"
                  />
                </Trans>
              </div>
            )}
          </div>
        </div>
      )}

      {totalExports > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-foreground text-sm font-medium">
            <Trans>Exports:</Trans>
          </div>
          <div className="space-y-1">
            {exportItems.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="text-muted-foreground flex items-center gap-2 text-sm"
              >
                <Download className="h-4 w-4" />
                <span className="truncate">{item.name}</span>
              </div>
            ))}
            {exportItems.length > 5 && (
              <div className="text-muted-foreground text-xs">
                <Trans>
                  and{" "}
                  <Plural
                    value={exportItems.length - 5}
                    one="# more export"
                    other="# more exports"
                  />
                </Trans>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
