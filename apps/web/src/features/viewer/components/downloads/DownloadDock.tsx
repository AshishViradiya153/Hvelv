"use client";

import { useEffect, useRef, useState } from "react";
import { Plural, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { CircularProgressCombined } from "@hvelv/ui/components/circularLoading";
import {
  ChevronDown,
  ChevronUp,
  Download,
  X,
} from "@hvelv/ui/components/icons";

import { orgFetch } from "@/lib/fetcher";

import { newlyCompletedIds, selectDockRows } from "./dockRows";
import {
  downloadActionOutcome,
  downloadJobPath,
  downloadStatusLabel,
  readDownloadError,
  readDownloadStatus,
} from "./downloadClient";
import { useDownloads } from "./DownloadProvider";
import { isDownloadActive, type DownloadJob } from "./types";

function useStatusLabel(status: DownloadJob["status"]): string {
  const { i18n } = useLingui();
  return downloadStatusLabel(status, msgTr(i18n));
}

function Row({
  item,
  onDone,
  highlight,
}: {
  item: DownloadJob;
  onDone: () => void;
  highlight?: boolean | undefined;
}) {
  const { t, i18n } = useLingui();
  const [busy, setBusy] = useState(false);
  const stateLabel = useStatusLabel(item.status);
  const cancelIntentRef = useRef<string | null>(null);

  const handleCancel = async () => {
    setBusy(true);
    try {
      cancelIntentRef.current ??= crypto.randomUUID();
      const res = await orgFetch(downloadJobPath(item, "cancel"), {
        method: "POST",
        headers: { "Idempotency-Key": cancelIntentRef.current },
      });
      if (!res.ok)
        throw new Error(
          await readDownloadError(res, t`Cancel failed`, msgTr(i18n)),
        );
      cancelIntentRef.current = null;
      const outcome = downloadActionOutcome({
        action: "cancel",
        status: await readDownloadStatus(res),
        translate: msgTr(i18n),
      });
      if (outcome.tone === "success") toast.success(outcome.message);
      else toast.info(outcome.message);
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t`Cancel failed`);
    } finally {
      setBusy(false);
    }
  };

  const roundedPct =
    typeof item.progressPct === "number" ? Math.round(item.progressPct) : null;
  const progressValue =
    item.status === "QUEUED"
      ? null // indeterminate spinner while queued, like upload pending shows icon
      : item.status === "RUNNING"
        ? (roundedPct ?? null)
        : null;

  return (
    <div
      className={
        highlight
          ? "border-primary/40 bg-primary/5 flex items-center gap-2 rounded-md border px-2 py-1.5"
          : "flex items-center gap-2 rounded-md px-2 py-1.5"
      }
    >
      <div className="min-w-0 flex-1">
        <p className="text-foreground truncate text-xs font-medium">
          {item.fileName ?? t`Export`}
        </p>
        <p className="text-muted-foreground text-xs">
          {stateLabel}
          {item.status === "RUNNING" && roundedPct != null
            ? ` • ${roundedPct}%`
            : ""}
          {item.fileCount != null ? (
            <Plural value={item.fileCount} one=" • # file" other=" • # files" />
          ) : null}
        </p>
      </div>
      {item.status === "RUNNING" || item.status === "QUEUED" ? (
        <CircularProgressCombined
          value={progressValue}
          size={32}
          thickness={3}
        />
      ) : null}
      {item.isOwner && isDownloadActive(item) ? (
        <button
          type="button"
          onClick={handleCancel}
          disabled={busy}
          className="text-muted-foreground hover:text-foreground rounded px-1.5 py-0.5 text-xs transition-colors"
          title={t`Cancel export`}
        >
          {t`Cancel`}
        </button>
      ) : null}
    </div>
  );
}

export function DownloadDock() {
  const { t } = useLingui();
  const {
    dockDownloads: downloads,
    isDockOpen,
    closeDock,
    refresh,
    highlightJobId,
    error,
  } = useDownloads();
  const [minimized, setMinimized] = useState(false);
  const [lingerIds, setLingerIds] = useState<string[]>([]);
  const lingerRef = useRef<Set<string>>(new Set());
  const timersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const prevStatusRef = useRef(new Map<string, DownloadJob["status"]>());

  useEffect(() => {
    const prev = prevStatusRef.current;
    // A failure between polls would otherwise vanish from the dock silently.
    const failedNow = downloads.some(
      (download) =>
        download.status === "FAILED" &&
        prev.has(download.id) &&
        prev.get(download.id) !== "FAILED",
    );
    if (failedNow) toast.error(t`Export failed`);
    const newlyDone = newlyCompletedIds({
      downloads,
      previous: prev,
      lingering: lingerRef.current,
    });
    prevStatusRef.current = new Map(
      downloads.map((download) => [download.id, download.status]),
    );
    if (newlyDone.length === 0) return;

    for (const id of newlyDone) {
      lingerRef.current.add(id);
      timersRef.current.set(
        id,
        setTimeout(() => {
          lingerRef.current.delete(id);
          timersRef.current.delete(id);
          setLingerIds([...lingerRef.current]);
        }, 10_000),
      );
    }
    setLingerIds([...lingerRef.current]);
  }, [downloads, t]);

  useEffect(
    () => () => {
      for (const timer of timersRef.current.values()) clearTimeout(timer);
    },
    [],
  );

  if (!isDockOpen) return null;

  // A toast "View" must always have something to show, but never at the cost
  // of hiding an active row.
  const visible = selectDockRows({ downloads, lingerIds, highlightJobId });
  if (visible.length === 0 && !error) return null;
  const dockActiveCount = downloads.filter(isDownloadActive).length;
  // Finished rows can occupy slots; only active visible rows count.
  const hiddenActive =
    dockActiveCount - visible.filter(isDownloadActive).length;
  const activeLabel = (
    <Plural
      value={dockActiveCount}
      one="# export preparing"
      other="# exports preparing"
    />
  );

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50">
      <div className="bg-sidebar border-border pointer-events-auto w-[360px] rounded-lg border shadow-lg">
        <div className="border-b-border bg-muted/30 flex items-center justify-between border-b px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="bg-primary/10 flex size-6 items-center justify-center rounded-md">
              {dockActiveCount > 0 ? (
                (() => {
                  const running = visible.filter(
                    (v) =>
                      v.status === "RUNNING" &&
                      typeof v.progressPct === "number",
                  );
                  const headerValue =
                    running.length > 0
                      ? Math.round(
                          running.reduce(
                            (sum, v) => sum + (v.progressPct as number),
                            0,
                          ) / running.length,
                        )
                      : null;
                  return (
                    <CircularProgressCombined
                      value={headerValue}
                      size={20}
                      thickness={2}
                    />
                  );
                })()
              ) : (
                <Download className="text-primary size-3" />
              )}
            </div>
            <div>
              <h3 className="text-foreground text-xs font-semibold">
                {t`Exports`}
              </h3>
              <p className="text-muted-foreground text-xs">
                {dockActiveCount > 0 ? activeLabel : t`All exports ready`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMinimized((v) => !v)}
              className="h-6 w-6"
              aria-label={minimized ? t`Expand` : t`Minimize`}
              icon={
                minimized ? (
                  <ChevronUp className="size-3" />
                ) : (
                  <ChevronDown className="size-3" />
                )
              }
            />
            <Button
              variant="ghost"
              size="icon"
              onClick={() => closeDock()}
              aria-label={t`Close`}
              title={t`Close`}
              className="h-6 w-6"
              icon={<X className="size-3" />}
            />
          </div>
        </div>
        {!minimized && (
          <div className="bg-muted/20 flex max-h-[240px] flex-col gap-1 overflow-y-auto p-2">
            {error ? (
              <div className="flex items-center justify-between gap-2 px-2 py-1">
                <p className="text-destructive text-xs">{error.message}</p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void refresh()}
                  text={t`Try again`}
                />
              </div>
            ) : null}
            {visible.map((item) => (
              <Row
                key={item.id}
                item={item}
                onDone={() => void refresh()}
                highlight={item.id === highlightJobId}
              />
            ))}
            {hiddenActive > 0 ? (
              <p className="text-muted-foreground py-1 text-center text-xs">
                {t`${hiddenActive} more preparing`}
              </p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
