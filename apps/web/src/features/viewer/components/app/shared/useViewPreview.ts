"use client";

import { useMemo } from "react";

import { previewTokenFrom } from "./viewTypes";

/** One source for the cookie/URL preview decision across viewer clients. */
export function useViewPreview(
  searchParams: { [key: string]: string | string[] | undefined },
  isPreviewProp = false,
): { isPreview: boolean; previewToken: string | undefined } {
  const previewToken = useMemo(
    () => previewTokenFrom(searchParams),
    [searchParams],
  );
  return {
    isPreview: isPreviewProp || Boolean(previewToken),
    previewToken,
  };
}
