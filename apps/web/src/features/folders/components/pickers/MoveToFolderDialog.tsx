"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type SubmitEvent,
} from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  AlertCircle,
  File,
  Folder,
  FolderPlus,
} from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { ScrollText } from "@hvelv/ui/components/scrollText";

import { usePlanResourceGate } from "@/features/billing";
import {
  isDataroomScope,
  isPersonalScope,
  type ContentScope,
} from "@/features/content";
import useOrgFolderCount from "@/features/folders/hooks/useOrgFolderCount";
import { createFolder } from "@/lib/actions/folder";
import { refreshFolders } from "@/lib/query/refreshFolders";

import { FolderPickerStaticTree } from "./FolderPickerStaticTree";
import { LazyFolderTree } from "./LazyFolderTree";

const MOVE_PERMISSION_ERROR =
  "Some documents were not found or you don't have permission to move them";

const EMPTY_EXCLUDE_FOLDER_IDS: string[] = [];

const NEW_FOLDER_NAME_INPUT_ID = "move-to-folder-new-folder-name";

export type MoveToFolderCreateResult =
  | {
      success: true;
      folder: { id: string; name: string; parentId: string | null };
    }
  | { success: false; error: string };

interface MoveToFolderDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (
    targetFolderId: string | null,
  ) => Promise<{ success: boolean; error?: string | undefined }>;
  /** Creator for static surfaces (e.g. viewer uploads); scoped surfaces create without it. */
  onCreateFolder?:
    | ((
        name: string,
        parentId: string | null,
      ) => Promise<MoveToFolderCreateResult>)
    | undefined;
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
  };
  excludeFolderIds?: string[] | undefined;
  onSuccess?: (() => void) | undefined;
  scope?: ContentScope | undefined;
  folders?:
    Array<{ id: string; name: string; parentId: string | null }> | undefined;
  rootLabel?: string | undefined;
  treeLoading?: boolean | undefined;
  treeError?: boolean | undefined;
}

export function MoveToFolderDialog({
  isOpen,
  onClose,
  onConfirm,
  onCreateFolder,
  scope,
  items,
  excludeFolderIds = EMPTY_EXCLUDE_FOLDER_IDS,
  onSuccess,
  folders,
  rootLabel,
  treeLoading = false,
  treeError = false,
}: MoveToFolderDialogProps) {
  const { t } = useLingui();
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [isMoving, setIsMoving] = useState(false);
  const movingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const creatingRef = useRef(false);
  const [expandFolderId, setExpandFolderId] = useState<string | null>(null);
  const [revealSignal, setRevealSignal] = useState(0);

  // Scoped surfaces carry everything the org create action needs; static
  // surfaces must supply their own creator or creation stays hidden.
  const createFolderInScope = useCallback(
    async (
      name: string,
      parentId: string | null,
    ): Promise<MoveToFolderCreateResult> => {
      if (!scope) {
        return { success: false, error: t`Failed to create folder` };
      }
      const dataroom = isDataroomScope(scope);
      try {
        const result = await createFolder({
          organizationId: scope.organizationId,
          name,
          parentFolderId: parentId,
          activeFilter: dataroom ? "organization" : scope.activeFilter,
          dataRoomId: dataroom ? scope.dataroomId : null,
          space: isPersonalScope(scope) ? "personal" : "library",
        });
        if (!result.success) {
          return {
            success: false,
            error: result.error || t`Failed to create folder`,
          };
        }
        // Folder counts, sidebar tree and picker queries all read the same
        // invalidated keys; a refresh failure must not mask a created folder.
        await refreshFolders({
          orgSlug: scope.organizationSlug,
          isDataroom: dataroom,
          roomId: dataroom ? scope.dataroomId : undefined,
        }).catch(() => undefined);
        return { success: true, folder: result.data };
      } catch (cause) {
        return {
          success: false,
          error:
            cause instanceof Error ? cause.message : t`Failed to create folder`,
        };
      }
    },
    [scope, t],
  );

  const createFolderWith =
    onCreateFolder ?? (scope && !folders ? createFolderInScope : undefined);
  const canCreateFolder = Boolean(createFolderWith);

  const moveButtonRef = useRef<HTMLButtonElement>(null);
  const newFolderButtonRef = useRef<HTMLButtonElement>(null);

  // Org-capacity parity with CreateFolderButton: at-capacity users get the
  // upgrade dialog instead of typing a name into an inline server error.
  // The server action remains the authoritative cap check on submit.
  const orgCreationGateEnabled = Boolean(
    scope && !folders && !isDataroomScope(scope),
  );
  const { count: orgFolderCount, isPending: orgFolderCountIsPending } =
    useOrgFolderCount({
      organizationSlug: scope?.organizationSlug,
      organizationId: scope?.organizationId,
      enabled: orgCreationGateEnabled,
    });
  const {
    guard: guardCreateFolder,
    dataReady: createGateDataReady,
    LimitDialog,
  } = usePlanResourceGate({
    organizationSlug: scope?.organizationSlug ?? "",
    resource: "folders",
    count: orgFolderCount,
    countIsPending: orgFolderCountIsPending,
    enabled: orgCreationGateEnabled,
  });

  const resetCreateState = useCallback(() => {
    setCreateOpen(false);
    setCreateName("");
    setCreateError(null);
    setExpandFolderId(null);
  }, []);

  // Every close path (Escape, overlay, cancel, post-move) must start the next
  // open fresh: a retained selection pre-targets the following dialog.
  useEffect(() => {
    if (isOpen) return;
    setSelectedFolderId(null);
    setError(null);
    resetCreateState();
  }, [isOpen, resetCreateState]);

  const openCreateForm = useCallback(() => {
    setCreateError(null);
    setCreateOpen(true);
    // Re-clicking a create affordance while the form is open refocuses it.
    document.getElementById(NEW_FOLDER_NAME_INPUT_ID)?.focus();
  }, []);

  const guardedOpenCreateForm = useCallback(() => {
    guardCreateFolder(openCreateForm);
  }, [guardCreateFolder, openCreateForm]);

  const handleCancelCreate = useCallback(() => {
    resetCreateState();
    requestAnimationFrame(() => newFolderButtonRef.current?.focus());
  }, [resetCreateState]);

  const handleCreateFolderSubmit = async (
    event: SubmitEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!createFolderWith || creatingRef.current) return;
    const name = createName.trim();
    if (!name) {
      setCreateError(t`Folder name is required`);
      return;
    }
    creatingRef.current = true;
    setIsCreating(true);
    setCreateError(null);
    try {
      const result = await createFolderWith(name, selectedFolderId);
      if (result.success) {
        // Complete the task in place: select the new folder as destination
        // and reveal it under its parent. No navigation, no second dialog.
        setSelectedFolderId(result.folder.id);
        setExpandFolderId(result.folder.parentId);
        setRevealSignal((signal) => signal + 1);
        setCreateOpen(false);
        setCreateName("");
        // The input unmounts on success; land focus on the next task step.
        moveButtonRef.current?.focus();
      } else {
        setCreateError(result.error);
      }
    } catch (createSubmitError) {
      setCreateError(
        createSubmitError instanceof Error
          ? createSubmitError.message
          : t`Failed to create folder`,
      );
    } finally {
      creatingRef.current = false;
      setIsCreating(false);
    }
  };

  const foldersList = items.folders || [];
  const documentsList = items.documents || [];

  const totalFolders = foldersList.length;
  const totalDocuments = documentsList.length;

  const handleMove = async () => {
    if (movingRef.current) return;
    movingRef.current = true;
    setIsMoving(true);
    setError(null);

    const movePromise = onConfirm(selectedFolderId);

    toast.promise(movePromise, {
      loading: t`Moving folders...`,
      success: (result) => {
        if (result.success) {
          onSuccess?.();
          onClose();
          return t`Items moved successfully`;
        }
        // Partial failure: committed moves must refresh into view even
        // though the dialog stays open for the remaining items.
        onSuccess?.();
        throw new Error(result.error || t`Failed to move items`);
      },
      error: (error) => {
        const errorMessage =
          error instanceof Error
            ? error.message
            : t`Failed to move items. Please try again.`;
        setError(errorMessage);
        return errorMessage;
      },
    });

    movePromise
      .then(() => {
        movingRef.current = false;
        setIsMoving(false);
      })
      .catch(() => {
        movingRef.current = false;
        setIsMoving(false);
      });
  };

  const description = (() => {
    if (totalFolders > 0 && totalDocuments > 0) {
      return (
        <Trans>
          Move <Plural value={totalFolders} one="# folder" other="# folders" />{" "}
          and{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
          to the selected folder.
        </Trans>
      );
    }
    if (totalFolders > 0) {
      return (
        <Trans>
          Move <Plural value={totalFolders} one="# folder" other="# folders" />{" "}
          to the selected folder.
        </Trans>
      );
    }
    if (totalDocuments > 0) {
      return (
        <Trans>
          Move{" "}
          <Plural value={totalDocuments} one="# document" other="# documents" />{" "}
          to the selected folder.
        </Trans>
      );
    }
    return <Trans>Select a folder to move items to.</Trans>;
  })();

  const isPermissionError = error === MOVE_PERMISSION_ERROR;

  return (
    <>
      <Dialog
        key={isOpen ? "open" : "closed"}
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <DialogContent
          className="sm:max-w-2xl"
          onEscapeKeyDown={(event) => {
            // Radix dismisses from a document capture listener, before the
            // input's bubble handler: defer so Escape cancels the inline
            // create form instead of closing the dialog.
            if (createOpen && !isCreating) event.preventDefault();
          }}
        >
          {isPermissionError ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <AlertCircle className="text-destructive h-5 w-5" />
                  <Trans>Some documents couldn&apos;t be moved</Trans>
                </DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  <Trans>
                    A few of the selected documents either no longer exist or
                    you don&apos;t have permission to move them. Review your
                    selection and try again.
                  </Trans>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={onClose} text={t`Close`} />
                <Button
                  onClick={() => setError(null)}
                  text={t`Review selection`}
                />
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Folder className="h-5 w-5" />
                  <Trans>Move to Folder</Trans>
                </DialogTitle>
              </DialogHeader>
              <DialogSection>
                <DialogDescription className="text-muted-foreground mb-4">
                  {description}
                </DialogDescription>

                {(totalFolders > 0 || totalDocuments > 0) && (
                  <div className="mb-4 space-y-2">
                    {totalFolders > 0 && (
                      <div>
                        <div className="text-foreground mb-1 text-sm font-medium">
                          <Trans>Folders:</Trans>
                        </div>
                        <div className="space-y-1">
                          {foldersList.slice(0, 5).map((folder) => (
                            <div
                              key={folder.id}
                              className="text-muted-foreground flex items-center gap-1.5 text-sm"
                            >
                              <Folder className="h-4 w-4" />
                              <ScrollText>{folder.name}</ScrollText>
                              {((folder.documentsCount || 0) > 0 ||
                                (folder.foldersCount || 0) > 0) && (
                                <span className="text-muted-foreground text-xs">
                                  (
                                  {(folder.documentsCount || 0) > 0 && (
                                    <Plural
                                      value={folder.documentsCount || 0}
                                      one="# document"
                                      other="# documents"
                                    />
                                  )}
                                  {(folder.documentsCount || 0) > 0 &&
                                    (folder.foldersCount || 0) > 0 && <>, </>}
                                  {(folder.foldersCount || 0) > 0 && (
                                    <Plural
                                      value={folder.foldersCount || 0}
                                      one="# folder"
                                      other="# folders"
                                    />
                                  )}
                                  )
                                </span>
                              )}
                            </div>
                          ))}
                          {foldersList.length > 5 && (
                            <div className="text-muted-foreground text-xs">
                              <Trans>
                                and{" "}
                                <Plural
                                  value={foldersList.length - 5}
                                  one="# more folder"
                                  other="# more folders"
                                />
                              </Trans>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {totalDocuments > 0 && (
                      <div>
                        <div className="text-foreground mb-1 text-sm font-medium">
                          <Trans>Documents:</Trans>
                        </div>
                        <div className="space-y-1">
                          {documentsList.slice(0, 5).map((doc) => (
                            <div
                              key={doc.id}
                              className="text-muted-foreground flex items-center gap-1.5 text-sm"
                            >
                              <File className="h-4 w-4" />
                              <ScrollText>{doc.name}</ScrollText>
                            </div>
                          ))}
                          {documentsList.length > 5 && (
                            <div className="text-muted-foreground text-xs">
                              <Trans>
                                and{" "}
                                <Plural
                                  value={documentsList.length - 5}
                                  one="# more document"
                                  other="# more documents"
                                />
                              </Trans>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="text-foreground text-sm font-medium">
                      <Trans>Select destination folder:</Trans>
                    </div>
                    {canCreateFolder && !createOpen ? (
                      <Button
                        ref={newFolderButtonRef}
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isMoving || !createGateDataReady}
                        onClick={guardedOpenCreateForm}
                        icon={<FolderPlus className="h-4 w-4" />}
                        text={t`New folder`}
                      />
                    ) : null}
                  </div>
                  {folders ? (
                    <FolderPickerStaticTree
                      folders={folders}
                      selectedFolderId={selectedFolderId}
                      onSelectFolder={setSelectedFolderId}
                      excludeFolderIds={excludeFolderIds}
                      rootLabel={rootLabel ?? t`Root (No folder)`}
                      loading={treeLoading}
                      error={treeError}
                      onCreateFolderRequest={
                        canCreateFolder ? guardedOpenCreateForm : undefined
                      }
                      expandFolderId={expandFolderId}
                      expandSignal={revealSignal}
                    />
                  ) : scope ? (
                    <LazyFolderTree
                      scope={scope}
                      selectedFolderId={selectedFolderId}
                      onSelectFolder={setSelectedFolderId}
                      excludeFolderIds={excludeFolderIds}
                      rootLabel={rootLabel}
                      onCreateFolderRequest={
                        canCreateFolder ? guardedOpenCreateForm : undefined
                      }
                      expandFolderId={expandFolderId}
                      expandSignal={revealSignal}
                    />
                  ) : (
                    <FolderPickerStaticTree
                      folders={[]}
                      selectedFolderId={selectedFolderId}
                      onSelectFolder={setSelectedFolderId}
                      rootLabel={rootLabel ?? t`Root (No folder)`}
                      error
                    />
                  )}
                </div>

                {canCreateFolder && createOpen ? (
                  <form
                    onSubmit={handleCreateFolderSubmit}
                    className="mt-3 space-y-2"
                  >
                    <div className="space-y-2">
                      <Label htmlFor={NEW_FOLDER_NAME_INPUT_ID}>
                        <Trans>Folder name</Trans>
                      </Label>
                      <Input
                        id={NEW_FOLDER_NAME_INPUT_ID}
                        autoFocus
                        autoComplete="off"
                        value={createName}
                        disabled={isCreating}
                        aria-invalid={createError ? true : undefined}
                        placeholder={t`New folder name`}
                        onChange={(event) => setCreateName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Escape" && !isCreating) {
                            event.preventDefault();
                            event.stopPropagation();
                            handleCancelCreate();
                          }
                        }}
                      />
                      <p className="text-muted-foreground text-xs">
                        {selectedFolderId === null ? (
                          <Trans>
                            Created at the root and selected as the destination.
                          </Trans>
                        ) : (
                          <Trans>
                            Created inside the selected folder and selected as
                            the destination.
                          </Trans>
                        )}
                      </p>
                      {createError ? (
                        <p role="alert" className="text-destructive text-sm">
                          {createError}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isCreating}
                        onClick={handleCancelCreate}
                        text={t`Cancel`}
                      />
                      <Button
                        type="submit"
                        loading={isCreating}
                        disabled={isCreating || !createName.trim()}
                        icon={<FolderPlus className="h-4 w-4" />}
                        text={t`Create folder`}
                      />
                    </div>
                  </form>
                ) : null}

                {error && (
                  <div className="text-destructive mt-4 text-sm">{error}</div>
                )}
              </DialogSection>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={onClose}
                  disabled={isMoving}
                  text={t`Cancel`}
                />
                <Button
                  ref={moveButtonRef}
                  onClick={handleMove}
                  disabled={isMoving || isCreating}
                  className="gap-2"
                  loading={isMoving}
                  text={isMoving ? t`Moving` : t`Move`}
                  icon={<Folder className="h-4 w-4" />}
                />
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      {LimitDialog}
    </>
  );
}
