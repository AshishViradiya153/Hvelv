"use client";

import { createContext, useContext } from "react";
import dynamic from "next/dynamic";

import type { UploadSplitButtonProps } from "./UploadSplitButton";
import {
  UploadSplitButtonLoading,
  type UploadSplitButtonLoadingProps,
} from "./UploadSplitButtonLoading";

// dynamic's fallback receives no props; context passes the geometry to it.
const GeometryContext = createContext<UploadSplitButtonLoadingProps>({});

function LoadingFallback() {
  return <UploadSplitButtonLoading {...useContext(GeometryContext)} />;
}

const UploadSplitButton = dynamic(
  () => import("./UploadSplitButton").then((mod) => mod.UploadSplitButton),
  { ssr: false, loading: LoadingFallback },
);

export function LazyUploadSplitButton({
  variant,
  size,
  showText,
  showShortcut,
  showAutoUnzip,
  atCapacity,
  ...props
}: UploadSplitButtonProps) {
  const geometry: UploadSplitButtonLoadingProps = {
    variant,
    size,
    showText,
    showShortcut,
    showAutoUnzip,
    atCapacity,
  };

  return (
    <GeometryContext.Provider value={geometry}>
      <UploadSplitButton {...props} {...geometry} />
    </GeometryContext.Provider>
  );
}
