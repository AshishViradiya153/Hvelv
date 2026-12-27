"use client";

import { createContext, useContext, type RefObject } from "react";
import type Uppy from "@uppy/core";

export type UploadMeta = {
  organizationId?: string | undefined;
  relativePath?: string | null | undefined;
  uploadBatchId?: string | undefined;
  replaceDocumentId?: string | null | undefined;
  updateMode?: "replace" | "version" | null | undefined;
  targetParentId?: string | null | undefined;
  boardItemId?: string | null | undefined;
};
export type UploadBody = Record<string, unknown>;

export interface UppyContextValue {
  uppy: Uppy<UploadMeta, UploadBody> | null;
  pageCountMapRef: RefObject<Map<string, number | null>>;
  planExtensions: readonly string[] | null;
  isUploadOpen: boolean;
  openUploadModal: () => void;
  closeUploadModal: () => void;
  isUploadProgressOpen: boolean;
  openUploadProgress: () => void;
  closeUploadProgress: () => void;
}

export const UppyContext = createContext<UppyContextValue | undefined>(
  undefined,
);

export function createEmptyUppyContext(): UppyContextValue {
  return {
    uppy: null,
    pageCountMapRef: { current: new Map() },
    planExtensions: null,
    isUploadOpen: false,
    openUploadModal: () => {},
    closeUploadModal: () => {},
    isUploadProgressOpen: false,
    openUploadProgress: () => {},
    closeUploadProgress: () => {},
  };
}

const NO_UPPY: UppyContextValue = Object.freeze(createEmptyUppyContext());

export function useUppy() {
  return useContext(UppyContext) ?? NO_UPPY;
}
