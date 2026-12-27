"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";
import Uppy, { type UploadResult, type UppyFile } from "@uppy/core";
import { parseAsString, useQueryState } from "nuqs";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import type { PlanKey } from "@hvelv/stripe/catalog";

import { maxUploadBytes, planExtensions } from "@/features/billing";
import {
  versionAllowedExtensions,
  versionSourceCategory,
} from "@/features/documents";
import type { MoveToFolderCreateResult } from "@/features/folders";
import {
  clearFiles,
  clearUpdateMeta,
  fileImpliesFolder,
  firstFailedUploadMessage,
  flushUploadBatchWithRetry,
  stampBoardItemId,
  stampTargetParentId,
  stampUpdateMeta,
  stampUploadBatchId,
  uploadBatchIdFromFiles,
  uploadParentId,
  useFileRequestMessages,
  VIEWER_UPLOADS_PER_PAGE,
  type MyUploadsQuery,
  type MyUploadsTableQuery,
  type ViewerFolderRow,
} from "@/features/sharing";
import { useViewerResolvedTheme } from "@/features/viewer/components/app/branding";
import { useFileRequestUppySession } from "@/features/viewer/components/app/hooks/data/useFileRequestUppySession";
import {
  useCreateViewerFolder,
  useViewerFoldersQuery,
} from "@/features/viewer/components/app/hooks/data/useViewerFoldersQuery";
import { useViewerManage } from "@/features/viewer/components/app/hooks/data/useViewerManage";
import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { getUploadNote, isFileCategory } from "@/lib/constants/fileTypes";
import { isSystemFile } from "@/lib/utils/file/filterSystemFiles";
import { uppyThemeFromResolved } from "@/lib/utils/upload/uppyLocale";

import type { ViewerFolderScope } from "../CollectMyUploadsPanel";

const FOLDER_PARAM = "folder";
const EMPTY_VIEWER_FOLDERS: ViewerFolderRow[] = [];

export interface ViewerUploadsEngineOptions {
  linkId: string;
  initialPermissions: readonly string[] | null | undefined;
  allowFolderUpload: boolean;
  uploadEnabled: boolean;
  uploadPlanKey?: PlanKey | null | undefined;
  syncFolderWithUrl?: boolean | undefined;
  viewerId?: string | null | undefined;
}

export function useViewerUploadsEngine(options: ViewerUploadsEngineOptions) {
  const {
    linkId,
    initialPermissions,
    allowFolderUpload,
    uploadEnabled,
    uploadPlanKey = null,
    syncFolderWithUrl = false,
    viewerId = null,
  } = options;

  const messages = useFileRequestMessages();
  const { i18n, t } = useLingui();
  const tr = React.useMemo(() => msgTr(i18n), [i18n]);
  const resolvedTheme = useViewerResolvedTheme();
  const [error, setError] = React.useState<string | null>(null);
  const [isUploadOpen, setUploadOpen] = React.useState(false);
  const [isUploadProgressOpen, setIsUploadProgressOpen] = React.useState(false);
  const uppyRef = React.useRef<Uppy<UploadMeta, UploadBody> | null>(null);
  const isUploadingRef = React.useRef(false);

  const tusEndpoint = `/api/file-request/${linkId}/tus`;
  const extensions = planExtensions(uploadPlanKey);

  // Folder scope mirrors the `folder` URL param only on mounts that opt
  // into URL sync (collect page); room tabs keep it purely in state.
  const [folderParam, setFolderParam] = useQueryState(
    FOLDER_PARAM,
    parseAsString,
  );
  const trimmedFolderParam = folderParam?.trim();
  const [currentFolderId, setCurrentFolderId] =
    React.useState<ViewerFolderScope>(() =>
      allowFolderUpload && syncFolderWithUrl && trimmedFolderParam
        ? trimmedFolderParam
        : "root",
    );
  const [prevTrimmedFolderParam, setPrevTrimmedFolderParam] =
    React.useState(trimmedFolderParam);
  if (prevTrimmedFolderParam !== trimmedFolderParam) {
    setPrevTrimmedFolderParam(trimmedFolderParam);
    if (syncFolderWithUrl) {
      setCurrentFolderId(
        allowFolderUpload && trimmedFolderParam ? trimmedFolderParam : "root",
      );
    }
  }
  const [tableQuery, setTableQuery] = React.useState<MyUploadsTableQuery>({
    page: 1,
    perPage: VIEWER_UPLOADS_PER_PAGE,
    q: "",
    sort: "recent",
    dir: "desc",
  });
  const [postUploadSignal, setPostUploadSignal] = React.useState(0);

  const applyFolderChange = React.useCallback(
    (next: ViewerFolderScope, history: "push" | "replace" = "push") => {
      setCurrentFolderId(next);
      if (!syncFolderWithUrl || typeof window === "undefined") return;
      window.scrollTo(0, 0);
      void setFolderParam(next === "root" ? null : next, { history });
    },
    [syncFolderWithUrl, setFolderParam],
  );

  const handleQueryChange = React.useCallback((next: MyUploadsTableQuery) => {
    setTableQuery((prev) =>
      prev.page === next.page &&
      prev.perPage === next.perPage &&
      prev.q === next.q &&
      prev.sort === next.sort &&
      prev.dir === next.dir
        ? prev
        : next,
    );
  }, []);

  // Page resets on folder change live here (single owner, all paths);
  // the panel's own pager reset is UI-only and converges via onQueryChange.
  const [prevFolderId, setPrevFolderId] = React.useState(currentFolderId);
  let effectivePage = tableQuery.page;
  if (prevFolderId !== currentFolderId) {
    setPrevFolderId(currentFolderId);
    setTableQuery((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
    effectivePage = 1;
  }

  const uploadsQuery: MyUploadsQuery = React.useMemo(
    () => ({
      page: effectivePage,
      perPage: tableQuery.perPage,
      q: tableQuery.q.trim() || undefined,
      sort: tableQuery.sort,
      dir: tableQuery.dir,
      parentId: currentFolderId,
    }),
    [
      effectivePage,
      tableQuery.perPage,
      tableQuery.q,
      tableQuery.sort,
      tableQuery.dir,
      currentFolderId,
    ],
  );

  const manage = useViewerManage({
    linkId,
    initialPermissions,
    uploadEnabled,
    query: uploadsQuery,
    viewerId,
  });

  const foldersQuery = useViewerFoldersQuery(uploadEnabled ? linkId : null, {
    enabled: uploadEnabled && allowFolderUpload,
    viewerId,
  });
  const createFolderMutation = useCreateViewerFolder(linkId, viewerId);

  // Missing folder → root. Skip while refetching so new folders stay.
  const folders = foldersQuery.data;
  const foldersFetching = foldersQuery.isFetching;
  const folderInvalid =
    allowFolderUpload &&
    currentFolderId !== "root" &&
    folders !== undefined &&
    !foldersFetching &&
    !folders.some((file) => file.id === currentFolderId);

  const [prevFolderInvalid, setPrevFolderInvalid] =
    React.useState(folderInvalid);
  if (folderInvalid !== prevFolderInvalid) {
    setPrevFolderInvalid(folderInvalid);
    if (folderInvalid) {
      setCurrentFolderId("root");
      setTableQuery((prev) => (prev.page === 1 ? prev : { ...prev, page: 1 }));
    }
  }

  React.useEffect(() => {
    if (!folderInvalid || !syncFolderWithUrl) return;
    window.scrollTo(0, 0);
    void setFolderParam(null, { history: "replace" });
  }, [folderInvalid, syncFolderWithUrl, setFolderParam]);

  const targetParentIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    targetParentIdRef.current = uploadParentId(currentFolderId, folders);
  }, [currentFolderId, folders]);

  const [activeBoardItemId, setActiveBoardItemId] = React.useState<
    string | null
  >(null);
  const [activeBoardItemTitle, setActiveBoardItemTitle] = React.useState<
    string | null
  >(null);
  const boardItemIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    boardItemIdRef.current = activeBoardItemId;
  }, [activeBoardItemId]);
  const boardItemTargetParentIdRef = React.useRef<string | null>(null);

  const {
    canReplace,
    canVersion,
    canDelete,
    uploads: myUploads,
    pageFolders,
    quota,
    pageCount: myUploadsPageCount,
    loading: uploadsLoading,
    isPending: uploadsPending,
    error: uploadsError,
    refetch: refetchUploads,
    refreshMyUploads,
    replaceDocumentId,
    replaceName,
    updateMode,
    updateModeRef,
    replaceDocumentIdRef,
    replaceBusyRef,
    clearUpdateTarget,
    startReplace,
    startVersion,
  } = manage;

  const handleCreateFolder = React.useCallback(
    async (name: string): Promise<boolean> => {
      const parentId = targetParentIdRef.current;
      try {
        const res = await createFolderMutation.mutateAsync({
          name,
          parentId,
        });
        await refreshMyUploads();
        applyFolderChange(res.folder.id);
        return true;
      } catch {
        return false;
      }
    },
    [createFolderMutation, applyFolderChange, refreshMyUploads],
  );

  // Move-picker creation must not navigate the uploads panel into the new
  // folder (unlike handleCreateFolder above); the picker selects it instead.
  // The mutation invalidates the folders query, so the picker list refetches.
  const handleCreateFolderForMove = React.useCallback(
    async (
      name: string,
      parentId: string | null,
    ): Promise<MoveToFolderCreateResult> => {
      try {
        const res = await createFolderMutation.mutateAsync({ name, parentId });
        return {
          success: true,
          folder: {
            id: res.folder.id,
            name: res.folder.name,
            parentId: res.folder.parentId ?? parentId,
          },
        };
      } catch (error) {
        return {
          success: false,
          error:
            error instanceof Error ? error.message : t`Failed to create folder`,
        };
      }
    },
    [createFolderMutation, t],
  );

  // Version gating must survive paging: remember contentType per id.
  // Accumulated in state (not a ref) so the memo below reads it legally.
  const [versionContentTypeById, setVersionContentTypeById] = React.useState(
    () => new Map<string, string | null>(),
  );
  const [prevMyUploads, setPrevMyUploads] = React.useState(myUploads);
  if (prevMyUploads !== myUploads) {
    setPrevMyUploads(myUploads);
    setVersionContentTypeById((prev) => {
      let next: Map<string, string | null> | null = null;
      for (const row of myUploads) {
        if (prev.get(row.documentId) !== row.contentType) {
          next ??= new Map(prev);
          next.set(row.documentId, row.contentType);
        }
      }
      return next ?? prev;
    });
  }

  const versionTarget = React.useMemo(() => {
    if (updateMode !== "version" || !replaceDocumentId) return null;
    const onPage = myUploads.find(
      (row) => row.documentId === replaceDocumentId,
    );
    if (onPage) return onPage;
    const contentType = versionContentTypeById.get(replaceDocumentId);
    if (contentType === undefined) return null;
    return {
      documentId: replaceDocumentId,
      name: replaceName ?? "",
      contentType,
    } as const;
  }, [
    updateMode,
    replaceDocumentId,
    myUploads,
    replaceName,
    versionContentTypeById,
  ]);

  const activeUploadExtensions = React.useMemo(() => {
    if (updateMode === "version" && versionTarget) {
      return versionAllowedExtensions(
        { contentType: versionTarget.contentType },
        extensions,
      );
    }
    return extensions;
  }, [updateMode, versionTarget, extensions]);

  const prepareUpdateUpload = React.useCallback(() => {
    setError(null);
    if (uppyRef.current) clearFiles(uppyRef.current);
    setUploadOpen(true);
  }, []);

  const onStartReplace = React.useCallback(
    (documentId: string, name: string) => {
      if (!startReplace(documentId, name)) return;
      prepareUpdateUpload();
    },
    [startReplace, prepareUpdateUpload],
  );

  const onStartVersion = React.useCallback(
    (documentId: string, name: string) => {
      if (!startVersion(documentId, name)) return;
      prepareUpdateUpload();
    },
    [startVersion, prepareUpdateUpload],
  );

  const clearChecklistTarget = React.useCallback(() => {
    setActiveBoardItemId(null);
    setActiveBoardItemTitle(null);
    boardItemIdRef.current = null;
    boardItemTargetParentIdRef.current = null;
  }, []);

  const onOpenUpload = React.useCallback(() => {
    clearChecklistTarget();
    if (!uploadEnabled) return;
    if (replaceDocumentId && updateMode) {
      setError(null);
      setUploadOpen(true);
      return;
    }
    if (!isUploadingRef.current) {
      clearUpdateTarget();
      replaceBusyRef.current = null;
      if (uppyRef.current) clearUpdateMeta(uppyRef.current);
    }
    setError(null);
    setUploadOpen(true);
  }, [
    uploadEnabled,
    clearUpdateTarget,
    clearChecklistTarget,
    replaceBusyRef,
    replaceDocumentId,
    updateMode,
  ]);

  const clearReplaceTargetIfMatch = React.useCallback(
    (documentId: string) => {
      if (
        replaceDocumentId !== documentId &&
        replaceBusyRef.current !== documentId
      ) {
        return;
      }
      clearUpdateTarget();
      replaceBusyRef.current = null;
      if (uppyRef.current) clearUpdateMeta(uppyRef.current);
    },
    [replaceDocumentId, clearUpdateTarget, replaceBusyRef],
  );

  const handleDeleted = React.useCallback(
    (documentId: string) => {
      clearReplaceTargetIfMatch(documentId);
    },
    [clearReplaceTargetIfMatch],
  );

  const [isDragOver, setIsDragOver] = React.useState(false);
  const dragDepthRef = React.useRef(0);

  const dragScopeKey = `${uploadEnabled}`;
  const [prevDragScopeKey, setPrevDragScopeKey] = React.useState(dragScopeKey);
  if (dragScopeKey !== prevDragScopeKey) {
    setPrevDragScopeKey(dragScopeKey);
    if (!uploadEnabled) setIsDragOver(false);
  }

  React.useEffect(() => {
    if (!uploadEnabled) {
      dragDepthRef.current = 0;
    }
  }, [uploadEnabled]);

  React.useEffect(() => {
    if (!uploadEnabled || typeof document === "undefined") return;

    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      setIsDragOver(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
    };
    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsDragOver(false);
    };
    const onDrop = () => {
      dragDepthRef.current = 0;
      setIsDragOver(false);
    };

    document.addEventListener("dragenter", onDragEnter);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("dragleave", onDragLeave);
    document.addEventListener("drop", onDrop);
    return () => {
      dragDepthRef.current = 0;
      setIsDragOver(false);
      document.removeEventListener("dragenter", onDragEnter);
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("dragleave", onDragLeave);
      document.removeEventListener("drop", onDrop);
    };
  }, [uploadEnabled]);

  const onUppyComplete = React.useCallback(
    (result: UploadResult<UploadMeta, UploadBody>) => {
      const uppyInstance = uppyRef.current;
      const failed = result.failed ?? [];
      const successful = result.successful ?? [];
      const batchId = uploadBatchIdFromFiles(successful);
      const replaceDocumentId =
        replaceBusyRef.current ??
        successful
          .map(
            (file) =>
              (file.meta as { replaceDocumentId?: string | undefined })
                .replaceDocumentId,
          )
          .find((id) => typeof id === "string" && id.length > 0) ??
        null;
      const wasReplace = Boolean(replaceDocumentId);
      const completedUpdateMode = updateModeRef.current;

      try {
        if (successful.length > 0) {
          setError(null);
          if (batchId) {
            void flushUploadBatchWithRetry(linkId, batchId).then((sent) => {
              if (!sent) toast.error(messages.uploadNotifyFailed);
            });
          }

          if (wasReplace) {
            clearUpdateTarget();
            replaceBusyRef.current = null;
          }
          setPostUploadSignal((n) => n + 1);
          void refreshMyUploads();
          if (allowFolderUpload) void foldersQuery.refetch();
          if (wasReplace) {
            toast.success(
              completedUpdateMode === "version"
                ? t`Version added successfully`
                : t`File replaced successfully`,
            );
          } else {
            toast.success(messages.uploadSuccessToast(successful.length));
          }
        }

        if (failed.length > 0) {
          const failMessage =
            firstFailedUploadMessage(failed) || messages.uploadFailedFallback;
          setError(failMessage);
          if (successful.length > 0) {
            toast.warning(
              messages.uploadPartialSuccessToast(
                successful.length,
                failed.length,
              ),
            );
          } else if (wasReplace) {
            clearUpdateTarget();
            replaceBusyRef.current = null;
            if (uppyInstance) clearUpdateMeta(uppyInstance);
            toast.error(failMessage);
          } else {
            toast.error(failMessage);
          }
        }
      } finally {
        clearChecklistTarget();
        setIsUploadProgressOpen(false);
      }
    },
    [
      linkId,
      allowFolderUpload,
      messages,
      t,
      refreshMyUploads,
      foldersQuery,
      clearUpdateTarget,
      clearChecklistTarget,
      replaceBusyRef,
      updateModeRef,
    ],
  );

  const onUppyRestrictionFailed = React.useCallback(
    (file: UppyFile<UploadMeta, UploadBody> | undefined, error: Error) => {
      if (file && isSystemFile(file.name || file.id)) {
        return;
      }
      const detail = error.message.trim();
      toast.error(messages.uploadRestrictionToast.title, {
        description: detail
          ? messages.uploadRestrictionToast.descriptionWithDetail(detail)
          : messages.uploadRestrictionToast.descriptionEmpty,
      });
    },
    [messages],
  );

  const onUppyFileAdded = React.useCallback(
    (
      uppyInstance: Uppy<UploadMeta, UploadBody>,
      file: UppyFile<UploadMeta, UploadBody>,
    ) => {
      const replaceDocumentId = replaceDocumentIdRef.current;
      const mode = updateModeRef.current;
      if (!(replaceDocumentId && mode)) return;

      if (fileImpliesFolder(file)) {
        uppyInstance.removeFile(file.id);
        toast.error(messages.folderDisabledToast.title, {
          description: messages.folderDisabledToast.description,
        });
        return;
      }

      stampUpdateMeta(uppyInstance, {
        replaceDocumentId,
        updateMode: mode,
      });
      for (const otherFile of uppyInstance.getFiles()) {
        if (otherFile.id !== file.id) {
          uppyInstance.removeFile(otherFile.id);
        }
      }
    },
    [messages, replaceDocumentIdRef, updateModeRef],
  );

  const onUppyFilesAdded = React.useCallback(() => {
    setError(null);
    setUploadOpen(true);
  }, []);

  const onUppyUpload = React.useCallback(
    (uppyInstance: Uppy<UploadMeta, UploadBody>) => {
      stampUploadBatchId(uppyInstance);
      const replaceDocumentId = replaceDocumentIdRef.current;
      const mode = updateModeRef.current;
      if (replaceDocumentId && mode) {
        replaceBusyRef.current = replaceDocumentId;
        const files = uppyInstance.getFiles();
        if (files.length > 1) {
          for (let i = 1; i < files.length; i++) {
            const file = files[i];
            if (file) uppyInstance.removeFile(file.id);
          }
          toast.warning(
            t`Only one file is used for replace / version - extra files were removed.`,
          );
        }
        stampUpdateMeta(uppyInstance, {
          replaceDocumentId,
          updateMode: mode,
        });
      } else {
        replaceBusyRef.current = null;
        clearUpdateMeta(uppyInstance);
        const boardItemId = boardItemIdRef.current;
        stampTargetParentId(
          uppyInstance,
          boardItemId
            ? boardItemTargetParentIdRef.current
            : targetParentIdRef.current,
        );
        stampBoardItemId(uppyInstance, boardItemId);
      }
      setUploadOpen(false);
      setIsUploadProgressOpen(true);
    },
    [t, replaceBusyRef, replaceDocumentIdRef, updateModeRef],
  );

  const openChecklistUpload = React.useCallback(
    (
      itemId: string,
      targetParentId: string | null = null,
      title: string | null = null,
    ) => {
      if (!uploadEnabled) return;
      setActiveBoardItemId(itemId);
      setActiveBoardItemTitle(title?.trim() ? title.trim() : null);
      boardItemIdRef.current = itemId;
      boardItemTargetParentIdRef.current = targetParentId;
      if (!isUploadingRef.current) {
        clearUpdateTarget();
        replaceBusyRef.current = null;
        if (uppyRef.current) clearUpdateMeta(uppyRef.current);
      }
      setError(null);
      setUploadOpen(true);
    },
    [uploadEnabled, clearUpdateTarget, replaceBusyRef],
  );

  const { uppy, isUploading } = useFileRequestUppySession({
    enabled: uploadEnabled,
    linkId,
    tusEndpoint,
    allowFolderUpload,
    extensions,
    maxFileSize: maxUploadBytes(uploadPlanKey),
    activeUploadExtensions,
    folderDisabledToast: messages.folderDisabledToast,
    planMessages: messages.fileBlocked,
    locale: i18n.locale,
    doNotCloseTab: messages.doNotCloseTab,
    isUploadProgressOpen,
    handlers: {
      onComplete: onUppyComplete,
      onRestrictionFailed: onUppyRestrictionFailed,
      onFileAdded: onUppyFileAdded,
      onFilesAdded: onUppyFilesAdded,
      onUpload: onUppyUpload,
    },
  });
  React.useEffect(() => {
    uppyRef.current = uppy;
    isUploadingRef.current = isUploading;
  }, [uppy, isUploading]);

  const dashboardTheme = React.useMemo(
    () => uppyThemeFromResolved(resolvedTheme),
    [resolvedTheme],
  );

  const targetFolderName = React.useMemo(() => {
    if (!allowFolderUpload) return null;
    if (currentFolderId === "root") return null;
    return folders?.find((file) => file.id === currentFolderId)?.name ?? null;
  }, [allowFolderUpload, folders, currentFolderId]);

  const createUploadNote = React.useMemo(() => {
    const base = getUploadNote(tr, extensions);
    if (!targetFolderName) return base;
    return `${base} · ${t`To ${targetFolderName}`}`;
  }, [tr, extensions, targetFolderName, t]);

  const replaceTargetLabel = replaceName?.trim() || t`this upload`;
  const isVersionUpdate = updateMode === "version";
  const versionCategory = versionTarget
    ? versionSourceCategory({ contentType: versionTarget.contentType })
    : null;
  const versionCategoryLabel =
    versionCategory != null && isFileCategory(versionCategory)
      ? messages.fileCategoryLabels[versionCategory]
      : versionCategory;
  const updateDialogTitle = isVersionUpdate ? t`Add version` : t`Replace file`;
  const replaceDialogDescription = isVersionUpdate
    ? versionCategoryLabel
      ? t`Upload a new version (${versionCategoryLabel} files only, single file). The current name is kept.`
      : t`Upload a new version (single file). The current name is kept.`
    : t`Select a new file to replace ${replaceTargetLabel}.`;
  const replaceUploadNote = isVersionUpdate
    ? getUploadNote(tr, activeUploadExtensions)
    : t`Choose one file to replace “${replaceTargetLabel}”.`;

  return {
    uploadEnabled,
    allowFolderUpload,
    currentFolderId,
    applyFolderChange,
    handleQueryChange,
    canReplace,
    canVersion,
    canDelete,
    uploads: myUploads,
    pageFolders,
    quota,
    pageCount: myUploadsPageCount,
    uploadsLoading,
    uploadsPending,
    uploadsError,
    uploadsRefetch: refetchUploads,
    refreshMyUploads,
    replaceDocumentId,
    updateMode,
    updateModeRef,
    replaceBusyRef,
    clearUpdateTarget,
    clearChecklistTarget,
    onStartReplace,
    onStartVersion,
    onOpenUpload,
    openChecklistUpload,
    activeBoardItemId,
    activeBoardItemTitle,
    handleDeleted,
    handleCreateFolder,
    handleCreateFolderForMove,
    createFolderMutation,
    foldersQuery,
    folders: folders ?? EMPTY_VIEWER_FOLDERS,
    postUploadSignal,
    uppy,
    error,
    setError,
    isUploading,
    isUploadOpen,
    setUploadOpen,
    isUploadProgressOpen,
    setIsUploadProgressOpen,
    isDragOver,
    dashboardTheme,
    createUploadNote,
    updateDialogTitle,
    replaceDialogDescription,
    replaceUploadNote,
    messages,
  };
}

export type ViewerUploadsEngine = ReturnType<typeof useViewerUploadsEngine>;
