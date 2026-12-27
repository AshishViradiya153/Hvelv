"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { cn } from "@hvelv/ui/lib/utils";

import { UnsavedChangesDialog } from "@/components/common/UnsavedChangesDialog";
import { DocumentTypeIcon, type DocumentType } from "@/features/documents";

import { LinkPermissionToggleList } from "./LinkPermissionToggleList";
import { useNewFileLinkPermsSheet } from "./useNewFileLinkPermsSheet";

export type NewFilePermLink = { id: string; name: string | null };

export type NewFilePermDoc = {
  id: string;
  name: string;
  contentType?: string | null | undefined;
  type?: DocumentType | undefined;
};

interface NewFileLinkPermsSheetProps {
  open: boolean;
  onClose: (reason: "applied" | "dismissed") => void;
  documents: NewFilePermDoc[];
  links: NewFilePermLink[];
  dataRoomId: string | null;
  organizationId: string | null;
  organizationSlug: string | null;
}

export function NewFileLinkPermsSheet({
  open,
  onClose,
  documents,
  links,
  dataRoomId,
  organizationId,
  organizationSlug,
}: NewFileLinkPermsSheetProps) {
  const { t } = useLingui();
  const {
    isBulk,
    saving,
    hasUnsavedSelections,
    activeDocumentId,
    rowSelections,
    activeDocument,
    activeDocName,
    showUnsavedCloseConfirm,
    setShowUnsavedCloseConfirm,
    setSelectedDocumentId,
    setSelectionsForDocLink,
    requestClose,
    handleOpenChange,
    disableViewForAllLinks,
    handleApply,
  } = useNewFileLinkPermsSheet({
    documents,
    links,
    dataRoomId,
    organizationId,
    organizationSlug,
    onClose,
  });

  return (
    <>
      <UnsavedChangesDialog
        isOpen={showUnsavedCloseConfirm}
        onOpenChange={setShowUnsavedCloseConfirm}
        onDiscard={() => requestClose("dismissed")}
        onCancel={() => setShowUnsavedCloseConfirm(false)}
        description={t`You have unsaved permission changes for new files. Discard them and close?`}
      />
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <ResizableSheetContent
          side="left"
          storageKey="new-file-link-permissions-sheet-width"
          defaultWidth={720}
          minWidth={420}
          className="flex h-[calc(100dvh-8px)] flex-col gap-0 overflow-hidden p-0"
          onInteractOutside={(e) => {
            if (hasUnsavedSelections && !saving) {
              e.preventDefault();
              setShowUnsavedCloseConfirm(true);
            }
          }}
          onEscapeKeyDown={(e) => {
            if (hasUnsavedSelections && !saving) {
              e.preventDefault();
              setShowUnsavedCloseConfirm(true);
            }
          }}
        >
          <SheetHeader className="border-border shrink-0 border-b px-4 py-4 text-left">
            <SheetTitle>{t`New file permissions`}</SheetTitle>
            <SheetDescription className="sr-only">
              {isBulk
                ? t`Pick a file, set view and download for each link, then repeat for the rest. Apply saves all files.`
                : t`Set view and download for each link. Nothing is saved until you apply.`}
            </SheetDescription>
          </SheetHeader>

          {links.length === 0 ? (
            <div className="text-muted-foreground px-4 py-6 text-sm">
              {t`No links in this dataroom use the approve-each-new-file policy for your account.`}
            </div>
          ) : (
            <div
              className={cn(
                "flex min-h-0 flex-1 flex-col overflow-hidden",
                isBulk && "sm:flex-row",
              )}
            >
              {isBulk ? (
                <aside className="border-border bg-muted/30 flex max-h-[40vh] min-h-0 flex-col gap-0.5 overflow-y-auto border-b p-1 sm:max-h-none sm:w-56 sm:shrink-0 sm:border-r sm:border-b-0">
                  {documents.map((doc) => {
                    const isActive = doc.id === activeDocumentId;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        disabled={saving}
                        onClick={() => setSelectedDocumentId(doc.id)}
                        aria-current={isActive ? "true" : undefined}
                        aria-label={doc.name}
                        className={cn(
                          "group flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors",
                          "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                          isActive &&
                            "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
                        )}
                      >
                        <DocumentTypeIcon
                          value={doc.contentType ?? doc.type}
                          className={cn(
                            "shrink-0 transition-colors",
                            "text-sidebar-foreground",
                            "group-hover:text-sidebar-accent-foreground",
                            isActive && "text-sidebar-accent-foreground",
                          )}
                          size={20}
                        />
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-sm transition-colors",
                            "text-sidebar-foreground",
                            "group-hover:text-sidebar-accent-foreground",
                            isActive && "text-sidebar-accent-foreground",
                          )}
                        >
                          {doc.name}
                        </span>
                      </button>
                    );
                  })}
                </aside>
              ) : null}
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                {isBulk ? (
                  <div className="border-border flex shrink-0 items-start gap-2 border-b px-4 py-2">
                    <DocumentTypeIcon
                      value={
                        activeDocument?.contentType ?? activeDocument?.type
                      }
                      className="mt-0.5 shrink-0"
                      size={20}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate text-sm font-medium">
                        {activeDocName}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {t`View is enabled by default on all links; remove it to disable access.`}
                      </p>
                    </div>
                  </div>
                ) : null}
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
                  {activeDocumentId ? (
                    <LinkPermissionToggleList
                      docId={activeDocumentId}
                      links={links}
                      rowSelections={rowSelections}
                      saving={saving}
                      setSelectionsForDocLink={setSelectionsForDocLink}
                    />
                  ) : null}
                </div>
              </div>
            </div>
          )}

          <SheetFooter className="shrink-0 flex-wrap">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              text={t`Skip for now`}
              onClick={() => {
                if (hasUnsavedSelections) {
                  setShowUnsavedCloseConfirm(true);
                } else {
                  requestClose("dismissed");
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={saving || links.length === 0 || !activeDocumentId}
              text={t`Disable view (all links)`}
              onClick={disableViewForAllLinks}
            />
            <Button
              type="button"
              className="sm:ml-auto"
              disabled={saving || documents.length === 0 || links.length === 0}
              loading={saving}
              text={saving ? t`Applying` : t`Apply permissions`}
              onClick={() => void handleApply()}
            />
          </SheetFooter>
        </ResizableSheetContent>
      </Sheet>
    </>
  );
}
