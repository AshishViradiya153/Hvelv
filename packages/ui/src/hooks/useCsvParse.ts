"use client";

import * as React from "react";

import {
  delimiterForFileName,
  parseDelimitedText,
  type DelimitedParse,
} from "../lib/parseDelimitedText";

const CSV_PARSE_SYNC_LIMIT = 200_000;

type ParseReply = {
  id: number;
  result?: DelimitedParse | undefined;
  error?: string | undefined;
};

interface WorkerParseState {
  text: string;
  result: DelimitedParse | null;
  error: string | null;
}

const EMPTY_WORKER_STATE: WorkerParseState = {
  text: "",
  result: null,
  error: null,
};

export function useDelimitedParse(text: string, fileName?: string) {
  const delimiter = React.useMemo(
    () => delimiterForFileName(fileName),
    [fileName],
  );
  const isLarge = text.length > CSV_PARSE_SYNC_LIMIT;

  const syncResult = React.useMemo<DelimitedParse | null>(() => {
    if (isLarge) return null;
    return parseDelimitedText(text, delimiter);
  }, [isLarge, text, delimiter]);

  const [workerState, setWorkerState] =
    React.useState<WorkerParseState>(EMPTY_WORKER_STATE);
  const workerRef = React.useRef<Worker | null>(null);
  const requestIdRef = React.useRef(0);

  const [prevParseKey, setPrevParseKey] = React.useState({
    isLarge,
    text,
    fileName,
  });
  if (
    prevParseKey.isLarge !== isLarge ||
    prevParseKey.text !== text ||
    prevParseKey.fileName !== fileName
  ) {
    setPrevParseKey({ isLarge, text, fileName });
    setWorkerState(
      isLarge ? { text, result: null, error: null } : EMPTY_WORKER_STATE,
    );
  }

  React.useEffect(() => {
    if (!isLarge) {
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    let cancelled = false;

    const parseOnMainThread = () => {
      window.setTimeout(() => {
        if (cancelled) return;
        try {
          setWorkerState({
            text,
            result: parseDelimitedText(text, delimiter),
            error: null,
          });
        } catch (err) {
          setWorkerState({
            text,
            result: null,
            error: err instanceof Error ? err.message : "Could not parse file.",
          });
        }
      }, 0);
    };

    const runInWorker = () => {
      let worker: Worker;
      try {
        worker = new Worker(
          new URL("../components/csvParse.worker.js", import.meta.url),
        );
      } catch {
        parseOnMainThread();
        return;
      }

      workerRef.current?.terminate();
      workerRef.current = worker;

      worker.onmessage = (event: MessageEvent<ParseReply>) => {
        if (cancelled || event.data.id !== requestId) return;

        // Drop the worker's copy of the text; it would stay resident until unmount.
        worker.terminate();
        workerRef.current = null;

        if (event.data.error) {
          setWorkerState({ text, result: null, error: event.data.error });
        } else {
          setWorkerState({
            text,
            result: event.data.result ?? null,
            error: null,
          });
        }
      };

      worker.onerror = () => {
        if (cancelled) return;
        worker.terminate();
        workerRef.current = null;
        parseOnMainThread();
      };

      worker.postMessage({ id: requestId, text, fileName });
    };

    runInWorker();

    return () => {
      cancelled = true;
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [isLarge, text, delimiter, fileName]);

  const workerMatches = workerState.text === text;
  const parsed = isLarge
    ? workerMatches
      ? workerState.result
      : null
    : syncResult;
  const error = isLarge ? (workerMatches ? workerState.error : null) : null;
  const isParsing = isLarge
    ? !workerMatches ||
      (workerState.result === null && workerState.error === null)
    : false;

  return { parsed, isParsing, error };
}
