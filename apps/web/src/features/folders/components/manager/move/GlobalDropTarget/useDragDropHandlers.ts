"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { useActiveOrganization } from "@/features/organization";
import type { useUppy } from "@/hooks/upload/uppyContext";
import { isSystemFile } from "@/lib/utils/file/filterSystemFiles";
import { hasNestedPaths } from "@/lib/utils/upload/paths";
import { MAX_FILES_BATCH } from "@/lib/utils/upload/uppyLimits";

import { traverseFolder, type FileWithRelativePath } from "./folderTraversal";

interface DragDropHandlersOptions {
  activate: () => void;
  processFiles: (filesToAdd: FileWithRelativePath[]) => Promise<void>;
  pendingFilesRef: { current: FileWithRelativePath[] | null };
  skippedBundlesRef: { current: Set<string> };
  gateReady: boolean;
  allowNested: (hasStructure: boolean) => boolean;
  docReady: boolean;
  docGuard: (onAllow: () => void) => void;
  uppy: ReturnType<typeof useUppy>["uppy"];
  activeOrganization: ReturnType<
    typeof useActiveOrganization
  >["activeOrganization"];
}

const isInsideBlockedDropzone = (target: EventTarget | null): boolean => {
  if (!(target instanceof Element)) return false;

  const blocked = target.closest(
    [
      '[role="dialog"]',
      "[data-radix-dialog-content]",
      "[data-radix-alert-dialog-content]",
      '[data-prevent-global-drop="true"]',
      "[data-upload-dialog]",
      ".uppy-Dashboard",
      ".uppy-DragDrop",
      ".uppy-Dropzone",
    ].join(","),
  );

  return Boolean(blocked);
};

export function useDragDropHandlers({
  activate,
  processFiles,
  pendingFilesRef,
  skippedBundlesRef,
  gateReady,
  allowNested,
  docReady,
  docGuard,
  activeOrganization,
}: DragDropHandlersOptions) {
  const { t } = useLingui();
  const dragCounterRef = useRef(0);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    const blockBrowserDrop = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) {
        e.preventDefault();
      }
    };
    document.addEventListener("dragover", blockBrowserDrop);
    document.addEventListener("drop", blockBrowserDrop);
    return () => {
      document.removeEventListener("dragover", blockBrowserDrop);
      document.removeEventListener("drop", blockBrowserDrop);
    };
  }, []);

  const handleDragEnter = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      if (isInsideBlockedDropzone(e.target)) return;

      e.preventDefault();
      e.stopPropagation();
      dragCounterRef.current += 1;
      setIsDragOver(true);
      activate();
    },
    [activate],
  );

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    if (isInsideBlockedDropzone(e.target)) return;

    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;

    if (dragCounterRef.current === 0) {
      setIsDragOver(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    if (isInsideBlockedDropzone(e.target)) return;

    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      if (isInsideBlockedDropzone(e.target)) return;

      e.preventDefault();
      e.stopPropagation();

      dragCounterRef.current = 0;
      setIsDragOver(false);

      try {
        let filesToAdd: FileWithRelativePath[] = [];
        let droppedDirectory = false;
        skippedBundlesRef.current = new Set();

        if (e.dataTransfer.items.length > 0) {
          const items = Array.from(e.dataTransfer.items);
          // One budget across every dropped item: traversal stops at the
          // same batch cap Uppy enforces.
          const budget = { remaining: MAX_FILES_BATCH };
          const fileResults = await Promise.all(
            items.map(async (item) => {
              interface DataTransferItemWithEntry extends DataTransferItem {
                getAsEntry?: (() => FileSystemEntry | null) | undefined;
              }
              const itemWithEntry = item as DataTransferItemWithEntry;
              const entry =
                (typeof item.webkitGetAsEntry === "function" &&
                  item.webkitGetAsEntry()) ??
                (typeof itemWithEntry.getAsEntry === "function" &&
                  itemWithEntry.getAsEntry()) ??
                null;

              if (entry) {
                if (entry.isDirectory) droppedDirectory = true;
                return traverseFolder(
                  entry,
                  "",
                  (name) => {
                    skippedBundlesRef.current.add(name);
                  },
                  budget,
                );
              }

              const file = item.getAsFile();
              if (file && !isSystemFile(file.name)) {
                return [file];
              }
              return [];
            }),
          );

          for (const fileResult of fileResults) {
            for (const file of fileResult) {
              filesToAdd.push(file);
            }
          }
        } else {
          const files = Array.from(e.dataTransfer.files);
          filesToAdd = files.filter((file) => !isSystemFile(file.name));
        }

        if (skippedBundlesRef.current.size > 0) {
          const skippedBundles = Array.from(skippedBundlesRef.current);
          const bundleNames = skippedBundles.join(", ");
          const verb = skippedBundles.length > 1 ? "are" : "is";
          toast.error(
            t`${bundleNames} ${verb} a macOS app bundle and can't be uploaded directly. Zip it first (right-click → Compress), then upload the archive.`,
          );
        }

        if (filesToAdd.length === 0) return;

        if (!docReady) return;

        docGuard(() => {
          const hasStructure = droppedDirectory || hasNestedPaths(filesToAdd);

          if (hasStructure && !gateReady) {
            pendingFilesRef.current = filesToAdd;
            activate();
            return;
          }

          if (!allowNested(hasStructure)) return;

          if (!activeOrganization?.id) {
            pendingFilesRef.current = filesToAdd;
            activate();
            return;
          }

          void processFiles(filesToAdd);
        });
      } catch (error) {
        console.error("Error handling file drop:", error);
        dragCounterRef.current = 0;
        setIsDragOver(false);
      }
    },
    [
      activeOrganization,
      activate,
      processFiles,
      gateReady,
      allowNested,
      docReady,
      docGuard,
      t,
      pendingFilesRef,
      skippedBundlesRef,
    ],
  );

  useEffect(() => {
    const handleDragEnd = (e: DragEvent) => {
      if (!e.dataTransfer?.dropEffect || e.dataTransfer.dropEffect === "none") {
        dragCounterRef.current = 0;
        setIsDragOver(false);
      }
    };

    document.addEventListener("dragend", handleDragEnd);

    return () => {
      document.removeEventListener("dragend", handleDragEnd);
      dragCounterRef.current = 0;
      setIsDragOver(false);
    };
  }, []);

  return {
    isDragOver,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
  };
}
