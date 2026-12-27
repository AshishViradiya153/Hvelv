/* @license Enterprise */

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Folder,
  HardDrive,
  LockerIcon,
} from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import { ScrollArea } from "@hvelv/ui/components/scrollArea";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { cn } from "@hvelv/ui/lib/utils";

import { TableEmptyState } from "@/components/common/tableEmptyState";
import { useRooms } from "@/features/datarooms";
import {
  cancelStorageImport,
  startStorageImport,
} from "@/lib/actions/orgStorageImport";
import { getMimeFromExtension } from "@/lib/constants/fileTypes";
import {
  invalidateOrgContent,
  invalidateOrgRooms,
  invalidateStorageLogs,
} from "@/lib/query/invalidation";
import { extensionOf } from "@/lib/storage/import/paths";
import type {
  ImportDestinationMode,
  ImportSelectionEntry,
} from "@/lib/storage/import/types";
import { formatFileSize } from "@/lib/utils/text/format";

import { DocumentTypeIcon } from "../../cells/DocumentTypeIcon";
import {
  BrowseListSkeleton,
  MODE_ICONS,
  MODE_ORDER,
  useImportJobPoll,
  useImportListLoader,
  type JobView,
  type ListedFile,
  type ListedFolder,
} from "./ImportWizardParts";
import { ImportWizardSteps } from "./ImportWizardSteps";

type Step = "browse" | "place" | "review" | "progress";

type Selection = Record<
  string,
  ImportSelectionEntry & { name: string; kind: "folder" | "file" }
>;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  organizationSlug: string;
  defaultMode?: ImportDestinationMode | undefined;
  defaultExistingRoomId?: string | null | undefined;
  lockedDestination?: boolean | undefined;
  targetFolderId?: string | null | undefined;
};

export function ImportWizard({
  open,
  onOpenChange,
  organizationId,
  organizationSlug,
  defaultMode = "library",
  defaultExistingRoomId = null,
  lockedDestination = false,
  targetFolderId = null,
}: Props) {
  const { i18n, t } = useLingui();
  const { datarooms } = useRooms({ organizationSlug, isArchived: false });

  const [step, setStep] = useState<Step>("browse");
  const completedJobRef = useRef<string | null>(null);
  const [crumbs, setCrumbs] = useState<Array<{ key: string; name: string }>>(
    [],
  );
  const [folders, setFolders] = useState<ListedFolder[]>([]);
  const [files, setFiles] = useState<ListedFile[]>([]);
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [listReady, setListReady] = useState(false);
  const [selection, setSelection] = useState<Selection>({});
  const [mode, setMode] = useState<ImportDestinationMode>(defaultMode);
  const [roomName, setRoomName] = useState("");
  const [existingRoomId, setExistingRoomId] = useState<string>(
    defaultExistingRoomId ?? "",
  );
  const [libraryVisible, setLibraryVisible] = useState(
    !(lockedDestination && defaultMode === "existing_room"),
  );
  const [manyPrefixes, setManyPrefixes] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [job, setJob] = useState<JobView | null>(null);

  const selectedItems = useMemo(() => Object.values(selection), [selection]);
  const selectedFolders = selectedItems.filter(
    (item) => item.kind === "folder",
  );
  const selectedCount = selectedItems.length;
  const folderCount = selectedFolders.length;
  const fileCount = selectedCount - folderCount;
  const manyPrefixSet = useMemo(() => new Set(manyPrefixes), [manyPrefixes]);
  const inFolder = crumbs.length > 0;
  const showListSkeleton = loading && !listReady;
  const showEmpty =
    listReady && !loading && folders.length === 0 && files.length === 0;
  const wizardSteps = lockedDestination
    ? (["browse", "review"] as const)
    : (["browse", "place", "review"] as const);
  const lockedRoom = datarooms.find(
    (room) => room.id === (defaultExistingRoomId ?? ""),
  );

  const onListError = useCallback(
    (error: string | undefined) => {
      toast.error(error || t`Could not list this folder`);
    },
    [t],
  );
  const { load, prefixRef, listCacheRef } = useImportListLoader({
    organizationId,
    onListError,
    setNextToken,
    setFolders,
    setFiles,
    setListReady,
    setLoading,
  });

  const { pollStalled, retryPoll, invalidatePoll } = useImportJobPoll({
    open,
    step,
    jobId: job?.id ?? null,
    jobStatus: job?.status ?? null,
    organizationId,
    onJob: setJob,
    onPollError: () => toast.error(t`Could not refresh import status.`),
  });

  const wasOpenRef = useRef(false);
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    listCacheRef.current.clear();
    invalidatePoll();
    setStep("browse");
    prefixRef.current = "";
    setCrumbs([]);
    setSelection({});
    setMode(defaultMode);
    setRoomName("");
    setExistingRoomId(defaultExistingRoomId ?? "");
    setLibraryVisible(!(lockedDestination && defaultMode === "existing_room"));
    setManyPrefixes([]);
    setJob(null);
    setFolders([]);
    setFiles([]);
    setNextToken(null);
    setListReady(false);
    setLoading(true);
    void load("");
  }, [
    open,
    defaultMode,
    defaultExistingRoomId,
    lockedDestination,
    load,
    invalidatePoll,
    listCacheRef,
    prefixRef,
  ]);

  // Imported items land in org/room lists that are staleTime-fresh and
  // focus-exempt — without this they stay invisible until manual refresh.
  useEffect(() => {
    if (job?.status !== "COMPLETED" || !job.id) return;
    if (completedJobRef.current === job.id) return;
    completedJobRef.current = job.id;
    void Promise.all([
      invalidateOrgContent(organizationSlug),
      invalidateOrgRooms(organizationSlug),
      invalidateStorageLogs(organizationSlug),
    ]);
  }, [job?.id, job?.status, organizationSlug]);

  const openFolder = (folder: ListedFolder) => {
    setCrumbs((current) => [
      ...current,
      { key: folder.key, name: folder.name },
    ]);
    void load(folder.key);
  };

  const goCrumb = (index: number) => {
    if (index < 0) {
      setCrumbs([]);
      void load("");
      return;
    }
    const crumb = crumbs[index];
    if (!crumb) return;
    setCrumbs(crumbs.slice(0, index + 1));
    void load(crumb.key);
  };

  const goBackOne = () => {
    if (crumbs.length <= 1) {
      goCrumb(-1);
      return;
    }
    goCrumb(crumbs.length - 2);
  };

  const toggle = (item: Selection[string]) => {
    setSelection((current) => {
      const next = { ...current };
      if (next[item.key]) delete next[item.key];
      else next[item.key] = item;
      return next;
    });
  };

  const startImport = async () => {
    const items: ImportSelectionEntry[] = selectedItems.map((item) => ({
      type: item.type,
      key: item.key,
    }));
    // When destination is locked to navigation context, never trust Place-step
    // state - force mode/room from props so the job matches where the user is.
    const resolvedMode = lockedDestination ? defaultMode : mode;
    const resolvedRoomId = lockedDestination
      ? (defaultExistingRoomId ?? "")
      : existingRoomId;
    const resolvedLibraryVisible =
      resolvedMode === "many_rooms"
        ? true
        : lockedDestination && resolvedMode === "existing_room"
          ? false
          : libraryVisible;

    setStarting(true);
    try {
      const result = await startStorageImport({
        organizationId: asOrganizationId(organizationId),
        items,
        destination: {
          mode: resolvedMode,
          libraryVisible: resolvedLibraryVisible,
          roomName: resolvedMode === "one_room" ? roomName : null,
          existingRoomId:
            resolvedMode === "existing_room" ? resolvedRoomId : null,
          manyRoomPrefixes:
            resolvedMode === "many_rooms" ? manyPrefixes : undefined,
          targetFolderId,
        },
      });
      if (!result.success) {
        toast.error(result.error || t`Could not start import`);
        return;
      }
      setJob({
        id: result.data.jobId,
        status: "QUEUED",
        errorMessage: null,
        stats: null,
      });
      void invalidateStorageLogs(organizationSlug);
      setStep("progress");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Could not start import`,
      );
    } finally {
      setStarting(false);
    }
  };

  const modeCopy: Record<
    ImportDestinationMode,
    { title: string; body: string }
  > = {
    library: {
      title: t`All Documents`,
      body: t`Mirror the folder tree in your library. Share later from any room.`,
    },
    one_room: {
      title: t`One dataroom`,
      body: t`Create a single dataroom from this selection.`,
    },
    many_rooms: {
      title: t`One dataroom per folder`,
      body: t`Each selected folder becomes its own dataroom.`,
    },
    existing_room: {
      title: t`Existing dataroom`,
      body: t`Add these files into a dataroom you already have.`,
    },
  };

  const canContinueFromPlace =
    mode === "library" ||
    (mode === "one_room" && roomName.trim().length > 0) ||
    (mode === "existing_room" && existingRoomId.length > 0) ||
    (mode === "many_rooms" && manyPrefixes.length > 0);

  const destinationSummary = (() => {
    const summaryMode = lockedDestination ? defaultMode : mode;
    if (lockedDestination && summaryMode === "existing_room") {
      return targetFolderId
        ? t`This folder`
        : (lockedRoom?.name ?? t`This dataroom`);
    }
    if (lockedDestination && summaryMode === "library") {
      return targetFolderId ? t`This folder` : t`All Documents`;
    }
    return modeCopy[summaryMode].title;
  })();

  const sheetTitle =
    lockedDestination && defaultMode === "existing_room"
      ? t`Import into this dataroom`
      : lockedDestination && defaultMode === "library"
        ? t`Import into All Documents`
        : t`Import from your bucket`;

  const sheetDescription = lockedDestination
    ? targetFolderId
      ? t`Selected files and folders land in this folder. Originals stay in your bucket.`
      : defaultMode === "existing_room"
        ? t`Selected files and folders land at the root of this dataroom. Originals stay in your bucket.`
        : t`Selected files and folders land at the root of All Documents. Originals stay in your bucket.`
    : t`Originals stay in place. We copy what you pick into Hvelv so viewing, sharing, and versions work.`;

  const done =
    job?.status === "COMPLETED" ||
    job?.status === "FAILED" ||
    job?.status === "CANCELLED";
  const statusLabel =
    job?.status === "COMPLETED"
      ? t`Import complete`
      : job?.status === "CANCELLED"
        ? t`Import cancelled`
        : done
          ? t`Import failed`
          : t`Copying into Hvelv…`;
  const total = job?.stats
    ? job.stats.copied + job.stats.skipped + job.stats.failed
    : 0;
  const percent =
    job?.stats && job.stats.listed > 0
      ? Math.min(100, Math.round((total / job.stats.listed) * 100))
      : job?.status === "QUEUED"
        ? 4
        : 12;
  const copiedCount = job?.stats?.copied ?? 0;
  const skippedCount = job?.stats?.skipped ?? 0;
  const failedCount = job?.stats?.failed ?? 0;
  const bytesLabel = formatFileSize(job?.stats?.bytesCopied ?? 0);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && starting) return;
        onOpenChange(next);
      }}
    >
      <ResizableSheetContent
        side="right"
        className="flex w-full flex-col sm:max-w-3xl"
      >
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            <HardDrive className="h-4 w-4" />
            {sheetTitle}
          </SheetTitle>
          <SheetDescription>{sheetDescription}</SheetDescription>
        </SheetHeader>

        <ImportWizardSteps
          steps={wizardSteps}
          step={step}
          browseLabel={t`Browse`}
          placeLabel={t`Place`}
          reviewLabel={t`Review`}
        />

        {step === "browse" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 border-b px-4 pb-3">
              {inFolder ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 cursor-pointer"
                  disabled={showListSkeleton && !listReady}
                  aria-label={t`Back`}
                  tooltip={t`Back`}
                  icon={<ChevronLeft className="h-4 w-4" />}
                  onClick={goBackOne}
                />
              ) : null}
              <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-sm">
                <button
                  type="button"
                  className={cn(
                    "hover:text-foreground shrink-0 cursor-pointer",
                    crumbs.length === 0
                      ? "text-foreground font-medium"
                      : "text-muted-foreground",
                  )}
                  disabled={showListSkeleton && !listReady}
                  onClick={() => goCrumb(-1)}
                >
                  {t`Bucket root`}
                </button>
                {crumbs.map((crumb, index) => (
                  <span key={crumb.key} className="flex items-center gap-1">
                    <ChevronRight className="text-muted-foreground h-3 w-3" />
                    <button
                      type="button"
                      className={cn(
                        "hover:text-foreground shrink-0 cursor-pointer",
                        index === crumbs.length - 1
                          ? "text-foreground font-medium"
                          : "text-muted-foreground",
                      )}
                      disabled={showListSkeleton && !listReady}
                      onClick={() => goCrumb(index)}
                    >
                      {crumb.name}
                    </button>
                  </span>
                ))}
              </div>
              {loading && listReady ? (
                <span className="text-muted-foreground shrink-0 text-xs">
                  {t`Updating…`}
                </span>
              ) : null}
            </div>
            <ScrollArea className="min-h-0 flex-1 px-2 py-1">
              {showListSkeleton ? <BrowseListSkeleton /> : null}
              {showEmpty ? (
                <TableEmptyState
                  icon={Folder}
                  title={t`Nothing to show here`}
                  description={
                    inFolder
                      ? t`This folder has no files we can import. Hvelv’s write prefix is always hidden.`
                      : t`No folders or files at the bucket root, or only Hvelv’s write prefix is here.`
                  }
                  actions={
                    inFolder ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="cursor-pointer"
                        icon={<ChevronLeft className="h-4 w-4" />}
                        text={t`Go back`}
                        onClick={goBackOne}
                      />
                    ) : null
                  }
                />
              ) : null}
              {!showListSkeleton
                ? folders.map((folder) => {
                    const checked = Boolean(selection[folder.key]);
                    const folderName = folder.name;
                    return (
                      <div
                        key={folder.key}
                        className="hover:bg-muted/40 flex items-center gap-3 rounded-md px-3 py-2"
                      >
                        <Checkbox
                          className="cursor-pointer"
                          aria-label={t`Select folder ${folderName}`}
                          checked={checked}
                          onCheckedChange={() =>
                            toggle({
                              type: "prefix",
                              key: folder.key,
                              name: folder.name,
                              kind: "folder",
                            })
                          }
                        />
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                          onClick={() => openFolder(folder)}
                        >
                          <Folder className="h-4 w-4 shrink-0" />
                          <span className="truncate">{folder.name}</span>
                        </button>
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-foreground cursor-pointer p-1"
                          aria-label={t`Open folder`}
                          onClick={() => openFolder(folder)}
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })
                : null}
              {!showListSkeleton
                ? files.map((file) => {
                    const checked = Boolean(selection[file.key]);
                    const fileName = file.name;
                    return (
                      <div
                        key={file.key}
                        role="checkbox"
                        tabIndex={0}
                        aria-checked={checked}
                        className="hover:bg-muted/40 flex cursor-pointer items-center gap-3 rounded-md px-4 py-2"
                        onClick={() =>
                          toggle({
                            type: "object",
                            key: file.key,
                            name: file.name,
                            kind: "file",
                          })
                        }
                        onKeyDown={(event) => {
                          if (event.key !== "Enter" && event.key !== " ")
                            return;
                          event.preventDefault();
                          toggle({
                            type: "object",
                            key: file.key,
                            name: file.name,
                            kind: "file",
                          });
                        }}
                      >
                        <Checkbox
                          className="cursor-pointer"
                          aria-label={t`Select file ${fileName}`}
                          checked={checked}
                          onCheckedChange={() =>
                            toggle({
                              type: "object",
                              key: file.key,
                              name: file.name,
                              kind: "file",
                            })
                          }
                          onClick={(event) => event.stopPropagation()}
                        />
                        <DocumentTypeIcon
                          value={getMimeFromExtension(extensionOf(file.name))}
                          size={16}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm">{file.name}</div>
                          <div className="text-muted-foreground text-xs">
                            {formatFileSize(file.size)}
                            {file.imported ? ` · ${t`Already in Hvelv`}` : ""}
                          </div>
                        </div>
                      </div>
                    );
                  })
                : null}
              {nextToken && !showListSkeleton ? (
                <div className="px-4 py-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="cursor-pointer"
                    loading={loading}
                    text={t`Load more`}
                    onClick={() =>
                      void load(prefixRef.current, nextToken, true)
                    }
                  />
                </div>
              ) : null}
            </ScrollArea>
            <div className="flex items-center justify-between border-t px-6 py-3">
              <div className="text-muted-foreground text-sm">
                {showListSkeleton
                  ? t`Loading folders and files…`
                  : selectedCount === 0
                    ? t`Select folders or files to import`
                    : t`${selectedCount} selected`}
              </div>
              <Button
                type="button"
                className="cursor-pointer"
                disabled={selectedCount === 0 || showListSkeleton}
                text={t`Continue`}
                onClick={() => {
                  if (!lockedDestination) {
                    setManyPrefixes(selectedFolders.map((item) => item.key));
                  }
                  setStep(lockedDestination ? "review" : "place");
                }}
              />
            </div>
          </div>
        ) : null}

        {step === "place" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
              <p className="text-muted-foreground mb-3 text-sm">
                {t`Choose where this import should land.`}
              </p>
              <ul className="border-border divide-border divide-y overflow-hidden rounded-lg border">
                {MODE_ORDER.map((item) => {
                  const Icon = MODE_ICONS[item];
                  const selected = mode === item;
                  return (
                    <li key={item}>
                      <button
                        type="button"
                        onClick={() => setMode(item)}
                        className={cn(
                          "focus-within:bg-muted/30 hover:bg-muted/30 flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors",
                          selected && "bg-muted/40",
                        )}
                      >
                        <span
                          className={cn(
                            "bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md",
                            selected && "text-foreground",
                          )}
                          aria-hidden
                        >
                          <Icon className="h-4.5 w-4.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-foreground block truncate text-sm font-medium">
                            {modeCopy[item].title}
                          </span>
                          <span className="text-muted-foreground block text-xs">
                            {modeCopy[item].body}
                          </span>
                        </span>
                        {selected ? (
                          <Check className="text-foreground h-4 w-4 shrink-0" />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {mode === "one_room" ? (
                <div className="mt-6 space-y-2">
                  <Label>{t`Dataroom name`}</Label>
                  <Input
                    value={roomName}
                    onChange={(event) => setRoomName(event.target.value)}
                    placeholder={t`Series B dataroom`}
                  />
                </div>
              ) : null}

              {mode === "existing_room" ? (
                <div className="mt-6 space-y-2">
                  <div className="text-sm font-medium">{t`Pick a dataroom`}</div>
                  {datarooms.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {t`No datarooms yet. Create one first, or choose another destination.`}
                    </p>
                  ) : (
                    <ul className="border-border divide-border divide-y overflow-hidden rounded-lg border">
                      {datarooms.map((room) => {
                        const selected = existingRoomId === room.id;
                        return (
                          <li key={room.id}>
                            <button
                              type="button"
                              onClick={() => setExistingRoomId(room.id)}
                              className={cn(
                                "hover:bg-muted/30 flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors",
                                selected && "bg-muted/40",
                              )}
                            >
                              <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md">
                                <LockerIcon className="h-4.5 w-4.5" />
                              </span>
                              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                {room.name}
                              </span>
                              {selected ? (
                                <Check className="h-4 w-4 shrink-0" />
                              ) : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}

              {mode === "many_rooms" ? (
                <div className="mt-6 space-y-2">
                  <div className="text-sm font-medium">
                    {t`Folders that become datarooms`}
                  </div>
                  {selectedFolders.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {t`Go back and select folders - each one becomes a dataroom.`}
                    </p>
                  ) : (
                    <ul className="border-border divide-border divide-y overflow-hidden rounded-lg border">
                      {selectedFolders.map((folder) => {
                        const checked = manyPrefixSet.has(folder.key);
                        return (
                          <li key={folder.key}>
                            <label
                              className={cn(
                                "hover:bg-muted/30 flex cursor-pointer items-center gap-3 px-4 py-3",
                                checked && "bg-muted/40",
                              )}
                            >
                              <Checkbox
                                className="cursor-pointer"
                                checked={checked}
                                onCheckedChange={(nextChecked) =>
                                  setManyPrefixes((current) =>
                                    nextChecked
                                      ? [...current, folder.key]
                                      : current.filter(
                                          (key) => key !== folder.key,
                                        ),
                                  )
                                }
                              />
                              <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md">
                                <Folder className="h-4 w-4" />
                              </span>
                              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                                {folder.name}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : null}

              {mode === "one_room" || mode === "existing_room" ? (
                <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    className="cursor-pointer"
                    checked={libraryVisible}
                    onCheckedChange={(checked) =>
                      setLibraryVisible(Boolean(checked))
                    }
                  />
                  {t`Also show in All Documents`}
                </label>
              ) : null}
            </ScrollArea>
            <div className="flex justify-between border-t px-6 py-3">
              <Button
                type="button"
                variant="outline"
                className="cursor-pointer"
                text={t`Back`}
                onClick={() => setStep("browse")}
              />
              <Button
                type="button"
                className="cursor-pointer"
                disabled={!canContinueFromPlace}
                text={t`Continue`}
                onClick={() => setStep("review")}
              />
            </div>
          </div>
        ) : null}

        {step === "review" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="space-y-4 px-6 py-4 text-sm">
              <div>
                <div className="text-muted-foreground text-xs uppercase">
                  {t`Selection`}
                </div>
                <div className="mt-1">
                  {i18n._(
                    plural(folderCount, {
                      one: "# folder",
                      other: "# folders",
                    }),
                  )}
                  ,{" "}
                  {i18n._(
                    plural(fileCount, {
                      one: "# file",
                      other: "# files",
                    }),
                  )}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground text-xs uppercase">
                  {t`Destination`}
                </div>
                <div className="mt-1">{destinationSummary}</div>
              </div>
              <p className="text-muted-foreground text-xs leading-relaxed">
                <Trans>
                  We copy files into Hvelv’s prefix in this bucket. Your
                  original objects are never deleted or overwritten. Unsupported
                  types are skipped.
                </Trans>
              </p>
            </div>
            <div className="mt-auto flex justify-between border-t px-6 py-3">
              <Button
                type="button"
                variant="outline"
                className="cursor-pointer"
                text={t`Back`}
                onClick={() => setStep(lockedDestination ? "browse" : "place")}
              />
              <Button
                type="button"
                className="cursor-pointer"
                loading={starting}
                text={t`Start import`}
                onClick={() => void startImport()}
              />
            </div>
          </div>
        ) : null}

        {step === "progress" ? (
          <div className="flex min-h-0 flex-1 flex-col px-6 py-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span>{statusLabel}</span>
                <Badge variant="secondary">{statusLabel}</Badge>
              </div>
              <div className="bg-foreground/10 h-2 overflow-hidden rounded-full">
                <div
                  className="bg-primary h-full rounded-full transition-all"
                  style={{ width: `${done ? 100 : percent}%` }}
                />
              </div>
              {job?.stats ? (
                <p className="text-muted-foreground text-sm">
                  {i18n._(
                    plural(copiedCount, {
                      one: "# copied",
                      other: "# copied",
                    }),
                  )}
                  {" · "}
                  {i18n._(
                    plural(skippedCount, {
                      one: "# skipped",
                      other: "# skipped",
                    }),
                  )}
                  {" · "}
                  {i18n._(
                    plural(failedCount, {
                      one: "# failed",
                      other: "# failed",
                    }),
                  )}
                  {" · "}
                  {bytesLabel}
                </p>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {t`Listing objects in your selection…`}
                </p>
              )}
              {job?.errorMessage ? (
                <p className="text-destructive text-sm">{job.errorMessage}</p>
              ) : null}
              {pollStalled ? (
                <div className="flex items-center gap-3">
                  <p className="text-destructive text-sm">
                    {t`Status updates stopped. The import may still be running.`}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={retryPoll}
                  >
                    {t`Retry`}
                  </Button>
                </div>
              ) : null}
              {job?.stats?.failedItems.length ? (
                <ul className="text-muted-foreground max-h-32 overflow-auto text-xs">
                  {job.stats.failedItems.map((item) => (
                    <li key={item.key}>
                      {item.key}: {item.error}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="mt-auto flex justify-between pt-6">
              {!done ? (
                <Button
                  type="button"
                  variant="outline"
                  className="cursor-pointer"
                  disabled={cancelling}
                  text={t`Cancel`}
                  onClick={() => {
                    if (!job || cancelling) return;
                    setCancelling(true);
                    void cancelStorageImport({
                      organizationId: asOrganizationId(organizationId),
                      jobId: job.id,
                    })
                      .then((result) => {
                        if (result.success) {
                          void invalidateStorageLogs(organizationSlug);
                        } else {
                          toast.error(result.error || t`Cancel failed`);
                        }
                      })
                      .catch((error: unknown) => {
                        toast.error(
                          error instanceof Error
                            ? error.message
                            : t`Cancel failed`,
                        );
                      })
                      .finally(() => {
                        setCancelling(false);
                      });
                  }}
                />
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  className="cursor-pointer"
                  text={t`Close`}
                  onClick={() => onOpenChange(false)}
                />
              )}
              {done && job.stats?.roomsCreated[0] ? (
                <Button
                  type="button"
                  className="cursor-pointer"
                  text={t`Open dataroom`}
                  onClick={() => {
                    const firstRoomId = job.stats?.roomsCreated[0];
                    if (firstRoomId) {
                      window.location.href = `/organization/${organizationSlug}/datarooms/${firstRoomId}`;
                    }
                  }}
                />
              ) : done ? (
                <Button
                  type="button"
                  className="cursor-pointer"
                  text={t`Open All Documents`}
                  onClick={() => {
                    window.location.href = `/organization/${organizationSlug}`;
                  }}
                />
              ) : null}
            </div>
          </div>
        ) : null}
      </ResizableSheetContent>
    </Sheet>
  );
}
