"use client";

import type { RefObject } from "react";
import Uppy from "@uppy/core";

import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { getFileCategoryFromMime } from "@/lib/constants/fileTypes";
import { isNestedPath } from "@/lib/utils/upload/paths";
import {
  getUppyFileData,
  validateUppyFilesPageCount,
} from "@/lib/utils/upload/uppyPages";

import { extractSheetNamesFromFile, type FileType } from "./uploadMetadata";

type FilesAddedOptions = {
  uppy: Uppy<UploadMeta, UploadBody> | null;
  usesProvidedUppy: boolean;
  gateReady: boolean;
  allowNested: (nested: boolean) => boolean;
  activePageCountMapRef: RefObject<Map<string, number | null>>;
  activeSheetNamesMapRef: RefObject<Map<string, string[]>>;
};

export function useUploadModalFilesAdded({
  uppy,
  usesProvidedUppy,
  gateReady,
  allowNested,
  activePageCountMapRef,
  activeSheetNamesMapRef,
}: FilesAddedOptions) {
  const handleFilesAdded = async (files: FileType[]) => {
    if (!uppy) return;

    if (files.length === 0) return;

    const nested = files.filter((file) =>
      isNestedPath(
        (file.meta as { relativePath?: string | null | undefined })
          .relativePath,
      ),
    );

    if (nested.length > 0 && gateReady && !allowNested(true)) {
      nested.forEach((file) => {
        uppy.removeFile(file.id);
      });
    }

    const remainingFiles = files.filter((file) =>
      uppy.getFiles().some((f) => f.id === file.id),
    );
    if (remainingFiles.length === 0) return;

    if (usesProvidedUppy) {
      void validateUppyFilesPageCount(uppy, remainingFiles, {
        pageCountMap: activePageCountMapRef.current,
      });
    }

    const sheetExtractionResults = await Promise.allSettled(
      remainingFiles.map(async (file) => {
        const uppyFile = uppy.getFiles().find((f) => f.id === file.id);
        if (!uppyFile) {
          return { fileId: file.id, sheetNames: null as string[] | null };
        }

        const fileCategory = getFileCategoryFromMime(uppyFile.type || "");
        if (fileCategory !== "sheet") {
          return { fileId: file.id, sheetNames: null };
        }

        const fileObj = getUppyFileData(uppyFile);
        if (!fileObj) {
          return { fileId: file.id, sheetNames: null };
        }

        const sheetNames = await extractSheetNamesFromFile(fileObj);
        return { fileId: file.id, sheetNames };
      }),
    );

    sheetExtractionResults.forEach((result) => {
      if (result.status === "fulfilled") {
        const { fileId, sheetNames } = result.value;
        if (sheetNames !== null && sheetNames.length > 0) {
          activeSheetNamesMapRef.current.set(fileId, sheetNames);
        }
      }
    });
  };

  const onFilesAdded = handleFilesAdded;

  return { onFilesAdded };
}
