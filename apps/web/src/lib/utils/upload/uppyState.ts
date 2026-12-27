import type { Body, Meta, Uppy } from "@uppy/core";

/** Uppy `State` is `Record<string, unknown>`: mistyped fields compile but are undefined at runtime. */
export function hasActiveUploads<M extends Meta, B extends Body>(
  uppy: Uppy<M, B> | null,
): boolean {
  if (!uppy) return false;

  const state = uppy.getState();
  if (Object.keys(state.currentUploads).length > 0) return true;

  return Object.values(state.files).some((file) => {
    const started = Boolean(file.progress.uploadStarted);
    const done = Boolean(file.progress.uploadComplete);
    const failed = Boolean(file.error);
    return started && !done && !failed;
  });
}
