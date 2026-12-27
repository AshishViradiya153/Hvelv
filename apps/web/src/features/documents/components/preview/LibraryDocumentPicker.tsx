"use client";

import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { CommandInput } from "@hvelv/ui/components/commandInput";
import {
  Check,
  ChevronLeft,
  FileText,
  Folder,
} from "@hvelv/ui/components/icons";
import { ScrollArea } from "@hvelv/ui/components/scrollArea";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { cn } from "@hvelv/ui/lib/utils";

import {
  useLibraryDocumentPicker,
  type PickerDoc,
} from "@/features/documents/hooks/useLibraryDocumentPicker";

export type { PickerDoc };

type Props = {
  organizationSlug: string;
  organizationId: string;
  excludeDocumentId?: string | null | undefined;
  selected: PickerDoc | null;
  onSelect: (next: PickerDoc | null) => void;
  disabled?: boolean | undefined;
  enabled?: boolean | undefined;
};

export function LibraryDocumentPicker({
  organizationSlug,
  organizationId,
  excludeDocumentId,
  selected,
  onSelect,
  disabled = false,
  enabled = true,
}: Props) {
  const { t } = useLingui();
  const picker = useLibraryDocumentPicker({
    organizationSlug,
    organizationId,
    excludeDocumentId,
    enabled,
  });
  const backFolderName = picker.currentFolderName;
  const selectedName = selected?.name;

  return (
    <div className="space-y-2">
      <div className="border-border bg-popover rounded-md border">
        <div className="shrink-0 border-b p-1">
          <CommandInput
            placeholder={t`Search documents…`}
            value={picker.search}
            onChange={(e) => picker.setSearch(e.target.value)}
            aria-label={t`Search documents`}
            disabled={disabled}
            autoFocus
          />
        </div>

        <div className="border-border h-56 overflow-hidden">
          <ScrollArea className="h-full">
            <div className="flex flex-col p-1" role="listbox">
              {picker.canGoBack ? (
                <button
                  type="button"
                  disabled={disabled}
                  className="hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium"
                  onClick={picker.goBack}
                >
                  <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                  <ScrollText>
                    {backFolderName ? t`Back · ${backFolderName}` : t`Back`}
                  </ScrollText>
                </button>
              ) : null}

              {picker.error ? (
                <p className="text-destructive px-3 py-6 text-center text-sm">
                  <Trans>Couldn&apos;t load library</Trans>
                </p>
              ) : picker.initialLoading ? (
                <p className="text-muted-foreground px-3 py-6 text-center text-sm">
                  {picker.searching ? (
                    <Trans>Searching…</Trans>
                  ) : (
                    <Trans>Loading…</Trans>
                  )}
                </p>
              ) : picker.rowCount === 0 ? (
                <p className="text-muted-foreground px-3 py-6 text-center text-sm">
                  {picker.searching ? (
                    <Trans>No documents match that search</Trans>
                  ) : picker.canGoBack ? (
                    <Trans>This folder is empty</Trans>
                  ) : (
                    <Trans>No documents found</Trans>
                  )}
                </p>
              ) : (
                <>
                  {picker.folders.map((folder) => {
                    const folderName = folder.name;
                    const hasKids =
                      folder.subtreeCounts.folders > 0 ||
                      folder.subtreeCounts.documents > 0;
                    return (
                      <button
                        key={folder.nodeId}
                        type="button"
                        disabled={disabled}
                        className="hover:bg-muted flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm"
                        aria-label={t`Open folder ${folderName}`}
                        onClick={() => picker.drillInto(folder)}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Folder className="text-muted-foreground h-4 w-4 shrink-0" />
                          <ScrollText className="font-medium">
                            {folderName}
                          </ScrollText>
                        </span>
                        {hasKids ? (
                          <ChevronLeft className="text-muted-foreground h-3 w-3 shrink-0 rotate-180 opacity-40" />
                        ) : null}
                      </button>
                    );
                  })}

                  {picker.documents.map((doc) => {
                    const isSelected = doc.documentId === selected?.documentId;
                    return (
                      <button
                        key={doc.documentId}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={disabled}
                        className={cn(
                          "hover:bg-muted flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                          isSelected && "bg-muted",
                        )}
                        onClick={() =>
                          onSelect({
                            documentId: doc.documentId,
                            name: doc.name,
                          })
                        }
                      >
                        <FileText className="text-muted-foreground h-4 w-4 shrink-0" />
                        <ScrollText className="flex-1 font-medium">
                          {doc.name}
                        </ScrollText>
                        {isSelected ? (
                          <Check className="text-foreground h-4 w-4 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          </ScrollArea>
        </div>
      </div>

      {picker.hasMore && picker.rowCount > 0 ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full"
          text={t`Load more`}
          disabled={disabled || picker.listBusy}
          loading={picker.loadingMore}
          onClick={picker.loadMore}
        />
      ) : null}

      {selected && selectedName ? (
        <p className="text-muted-foreground truncate text-xs">
          {t`Selected: ${selectedName}`}
        </p>
      ) : null}
    </div>
  );
}
