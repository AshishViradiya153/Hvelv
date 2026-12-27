"use client";

import { useRef, type RefObject } from "react";

type UploadMapsOptions = {
  externalPageCountMapRef: RefObject<Map<string, number | null>> | null;
  externalSheetNamesMapRef: RefObject<Map<string, string[]>> | null;
  usesProvidedUppy: boolean;
  globalPageCountMapRef: RefObject<Map<string, number | null>>;
};

export function useUploadModalMaps({
  externalPageCountMapRef,
  externalSheetNamesMapRef,
  usesProvidedUppy,
  globalPageCountMapRef,
}: UploadMapsOptions) {
  const internalPageCountMapRef = useRef<Map<string, number | null>>(new Map());
  const internalSheetNamesMapRef = useRef<Map<string, string[]>>(new Map());
  const activePageCountMapRef =
    externalPageCountMapRef ??
    (usesProvidedUppy ? internalPageCountMapRef : globalPageCountMapRef);
  const activeSheetNamesMapRef =
    externalSheetNamesMapRef ?? internalSheetNamesMapRef;

  return {
    activePageCountMapRef,
    activeSheetNamesMapRef,
  };
}
