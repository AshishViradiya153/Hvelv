"use client";

import { useCallback, useRef, useState } from "react";

/** Upload handle shared by task-action controls; free of Uppy runtime imports. */
export type UploadHandle = { startUpload: () => void };

export function useUploadCtl() {
  const ref = useRef<UploadHandle | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const onUploadingChange = useCallback(
    (value: boolean) => setIsUploading(value),
    [],
  );
  const register = useCallback((handle: UploadHandle | null) => {
    ref.current = handle;
  }, []);
  const startUpload = useCallback(() => ref.current?.startUpload(), []);

  return { isUploading, onUploadingChange, register, startUpload };
}
