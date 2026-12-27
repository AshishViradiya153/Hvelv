"use client";

import { useEffect, useMemo, useRef } from "react";
import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useRealtimeRunsWithTag } from "@trigger.dev/react-hooks";
import { z } from "zod";

import { fetcherSchema } from "@/lib/fetcher";
import { disabledQueryKey } from "@/lib/query/options";
import { parseStatus } from "@/lib/trigger/utils/status-schema";

type RunState =
  | "WAITING_FOR_DEPLOY"
  | "QUEUED"
  | "EXECUTING"
  | "REATTEMPTING"
  | "FROZEN"
  | "COMPLETED"
  | "CANCELED"
  | "FAILED"
  | "CRASHED"
  | "INTERRUPTED"
  | "SYSTEM_FAILURE"
  | "DELAYED"
  | "EXPIRED"
  | "TIMED_OUT"
  | "PENDING_VERSION"
  | "DEQUEUED"
  | "WAITING";

type DocStatus = {
  state: RunState | "IDLE";
  progress: number;
  text: string;
};

const ACTIVE = new Set<RunState>([
  "WAITING_FOR_DEPLOY",
  "QUEUED",
  "DEQUEUED",
  "EXECUTING",
  "REATTEMPTING",
  "FROZEN",
  "DELAYED",
  "PENDING_VERSION",
  "WAITING",
]);

const FAILED = new Set<RunState>([
  "FAILED",
  "CRASHED",
  "CANCELED",
  "SYSTEM_FAILURE",
  "TIMED_OUT",
  "EXPIRED",
  "INTERRUPTED",
]);

const IDLE: DocStatus = { state: "IDLE", progress: 0, text: "" };

const progressTokenSchema = z.object({ publicAccessToken: z.string() });

function clampProgress(n: number): number {
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}

function readMeta(
  metadata: unknown,
  progress: number,
  text: string,
): { progress: number; text: string } {
  try {
    const status = parseStatus(metadata);
    return { progress: clampProgress(status.progress), text: status.text };
  } catch {
    return { progress: clampProgress(progress), text };
  }
}

export function useDocProgress(
  versionId: string | null | undefined,
  opts?: { onDone?: (() => void) | undefined },
) {
  const { t } = useLingui();
  const onDone = opts?.onDone;

  const tokenUrl = versionId
    ? `/api/progress-token?documentVersionId=${versionId}`
    : null;

  const { data: tokenResult, error: tokenErr } = useQuery<{
    publicAccessToken: string;
  }>({
    queryKey: tokenUrl
      ? [tokenUrl]
      : disabledQueryKey("hooks/content/useDocProgress:tokenUrl"),
    queryFn: tokenUrl
      ? () => fetcherSchema(tokenUrl, progressTokenSchema)
      : skipToken,
  });

  const token = tokenResult?.publicAccessToken;
  const tokenError = tokenErr ?? null;
  const tokenLoading = Boolean(versionId && !tokenResult && !tokenErr);

  const tag = useMemo(
    () => (versionId ? `version:${versionId}` : ""),
    [versionId],
  );
  const enabled = Boolean(versionId && token);

  const { runs, error: runErr } = useRealtimeRunsWithTag(tag, {
    enabled,
    ...(token !== undefined ? { accessToken: token } : {}),
  });

  const latest = useMemo(() => {
    // Single-pass max (dates parsed once) instead of a full sort with
    // per-comparison Date construction.
    let best: (typeof runs)[number] | null = null;
    let bestAt = -Infinity;
    for (const run of runs) {
      const at = new Date(run.createdAt).getTime();
      if (at > bestAt) {
        bestAt = at;
        best = run;
      }
    }
    return best;
  }, [runs]);

  const status = useMemo((): DocStatus => {
    if (!latest) return IDLE;
    const state = latest.status as RunState;

    if (ACTIVE.has(state)) {
      const meta = readMeta(latest.metadata, 0, t`Processing...`);
      return { state, progress: meta.progress, text: meta.text };
    }
    if (state === "COMPLETED") {
      return {
        state: "COMPLETED",
        progress: 100,
        text: t`Processing complete`,
      };
    }
    if (FAILED.has(state)) {
      const meta = readMeta(latest.metadata, 0, t`Processing failed`);
      return { state, progress: meta.progress, text: meta.text };
    }
    return IDLE;
  }, [latest, t]);

  const loading =
    Boolean(versionId) && (tokenLoading || (enabled && !latest && !runErr));
  const busy = ACTIVE.has(status.state as RunState);
  const done = status.state === "COMPLETED";
  const failed = FAILED.has(status.state as RunState);
  const error = runErr
    ? new Error(runErr.message || "Failed to fetch progress")
    : tokenError
      ? new Error("Failed to fetch progress token")
      : null;

  const doneId = useRef<string | null>(null);
  useEffect(() => {
    if (!versionId || !done) {
      // Reset on non-done so a reprocess of the same version to completion
      // fires onDone again instead of being suppressed forever.
      doneId.current = null;
      return;
    }
    if (doneId.current === versionId) return;
    doneId.current = versionId;
    onDone?.();
  }, [versionId, done, onDone]);

  const show = Boolean(versionId) && !error && !done && (loading || busy);

  return { status, loading, busy, done, failed, error, show };
}
