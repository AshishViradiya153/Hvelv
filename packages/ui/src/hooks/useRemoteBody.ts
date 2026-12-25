"use client";

import * as React from "react";

import { isAbortError } from "@hvelv/shared/lib/abort";

import { readCappedResponseBytes } from "../lib/responseBytes";

const REMOTE_BODY_MAX_BYTES = 64 * 1024 * 1024;

async function readRemoteBody<T>(
  src: string,
  signal: AbortSignal,
  read: (bytes: Uint8Array<ArrayBuffer>) => Promise<T>,
  resourceLabel: string,
  options?: { maxBytes?: number | undefined },
): Promise<T> {
  const response = await fetch(src, { signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${resourceLabel} (${response.status})`);
  }

  const bytes = await readCappedResponseBytes(
    response,
    options?.maxBytes ?? REMOTE_BODY_MAX_BYTES,
    resourceLabel,
  );

  return read(bytes);
}

function useRemoteBody<T>(
  src: string,
  read: (bytes: Uint8Array<ArrayBuffer>) => Promise<T>,
  resourceLabel: string,
  options?: { maxBytes?: number | undefined },
): { data: T | null; error: string | undefined } {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<string>();

  const optionsRef = React.useRef(options);
  React.useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const [prevSrc, setPrevSrc] = React.useState(src);
  if (prevSrc !== src) {
    setPrevSrc(src);
    setData(null);
    setError(undefined);
  }

  React.useEffect(() => {
    const abortController = new AbortController();

    void readRemoteBody(
      src,
      abortController.signal,
      read,
      resourceLabel,
      optionsRef.current,
    )
      .then((next) => {
        if (abortController.signal.aborted) return;
        setData(next);
      })
      .catch((err: unknown) => {
        if (abortController.signal.aborted || isAbortError(err)) return;
        setError(
          err instanceof Error
            ? err.message
            : `Unknown ${resourceLabel} load error`,
        );
      });

    return () => {
      abortController.abort();
    };
  }, [src, read, resourceLabel]);

  return { data, error };
}

const readText = (bytes: Uint8Array<ArrayBuffer>) =>
  Promise.resolve(new TextDecoder().decode(bytes));
const readArrayBuffer = (bytes: Uint8Array<ArrayBuffer>) =>
  Promise.resolve(bytes.buffer);

export function useRemoteText(
  src: string,
  resourceLabel = "resource",
  options?: { maxBytes?: number | undefined },
) {
  return useRemoteBody(src, readText, resourceLabel, options);
}

export function useRemoteArrayBuffer(
  src: string,
  resourceLabel = "resource",
  options?: { maxBytes?: number | undefined },
) {
  return useRemoteBody(src, readArrayBuffer, resourceLabel, options);
}
