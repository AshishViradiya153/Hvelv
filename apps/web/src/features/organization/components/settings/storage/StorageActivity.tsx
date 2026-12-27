/* @license Enterprise */
"use client";

import { useState, type ComponentType } from "react";
import { useParams } from "next/navigation";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { msgTr, type TrMsg } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { OffsetPagination } from "@hvelv/ui/components/dataTable/pagination";
import {
  FolderLock,
  FolderSync,
  HardDrive,
  RefreshCw,
  Settings2,
  Unplug,
  Upload,
  XCircle,
} from "@hvelv/ui/components/icons";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import { STORAGE_ACTION } from "@/features/analytics";
import type { StorageLogRow } from "@/features/analytics/server";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import useStorageLogs from "@/features/organization/hooks/storage/useStorageLogs";

type Display = {
  label: string;
  Icon: ComponentType<{ className?: string | undefined }>;
};

const connectedLabel = msg`Storage connected`;
const updatedLabel = msg`Storage settings updated`;
const rotatedLabel = msg`Credentials rotated`;
const disconnectedLabel = msg`Storage disconnected`;
const scanEnabledLabel = msg`Scan enabled`;
const scanRevokedLabel = msg`Scan revoked`;
const importStartedLabel = msg`Import started`;
const importCancelledLabel = msg`Import cancelled`;

function storagePath(log: StorageLogRow): string | null {
  const prefix = log.keyPrefix?.replace(/\/$/, "");
  const bucket = log.bucket;
  if (prefix && bucket) return `${bucket}/${prefix}`;
  return bucket ?? prefix ?? null;
}

const LOG_SEPARATOR = <span className="text-muted-foreground/50"> · </span>;

function LogDetails({ log }: { log: StorageLogRow }) {
  const { t } = useLingui();
  const actor = log.actorName.trim();
  const region = log.region;
  const path = storagePath(log);
  const last4 = log.accessKeyIdLast4;
  const hasActor = actor.length > 0 && actor !== "-";

  return (
    <p className="text-muted-foreground text-xs leading-relaxed wrap-break-word">
      <FormattedDateTime
        date={log.timestamp}
        showTimeZoneAbbreviation={false}
        className="text-muted-foreground"
      />
      {hasActor ? (
        <>
          {LOG_SEPARATOR}
          <span className="text-muted-foreground/70">{t`by`} </span>
          <span className="text-foreground/90">{actor}</span>
        </>
      ) : null}
      {region ? (
        <>
          {LOG_SEPARATOR}
          <span className="text-muted-foreground/70">{t`region`} </span>
          <span className="text-foreground/90 font-mono">{region}</span>
        </>
      ) : null}
      {path ? (
        <>
          {LOG_SEPARATOR}
          <span className="text-muted-foreground/70">{t`bucket`} </span>
          <span className="text-foreground/90 font-mono">{path}</span>
        </>
      ) : null}
      {last4 ? (
        <>
          {LOG_SEPARATOR}
          <span className="text-muted-foreground/70">{t`access key`} </span>
          <span className="text-foreground/90 font-mono">{`···${last4}`}</span>
        </>
      ) : null}
    </p>
  );
}

function display(action: StorageLogRow["action"], translate: TrMsg): Display {
  if (action === STORAGE_ACTION.connected) {
    return { label: translate(connectedLabel), Icon: HardDrive };
  }
  if (action === STORAGE_ACTION.updated) {
    return { label: translate(updatedLabel), Icon: Settings2 };
  }
  if (action === STORAGE_ACTION.rotated) {
    return { label: translate(rotatedLabel), Icon: RefreshCw };
  }
  if (action === STORAGE_ACTION.scanEnabled) {
    return { label: translate(scanEnabledLabel), Icon: FolderSync };
  }
  if (action === STORAGE_ACTION.scanRevoked) {
    return { label: translate(scanRevokedLabel), Icon: FolderLock };
  }
  if (action === STORAGE_ACTION.importStarted) {
    return { label: translate(importStartedLabel), Icon: Upload };
  }
  if (action === STORAGE_ACTION.importCancelled) {
    return { label: translate(importCancelledLabel), Icon: XCircle };
  }
  return { label: translate(disconnectedLabel), Icon: Unplug };
}

function LogItem({ log, translate }: { log: StorageLogRow; translate: TrMsg }) {
  const { label, Icon } = display(log.action, translate);

  return (
    <li>
      <div className="hover:bg-muted/40 flex gap-3 px-4 py-3 transition-colors">
        <Icon className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1">
          <span className="text-foreground text-sm font-medium">{label}</span>
          <LogDetails log={log} />
        </div>
      </div>
    </li>
  );
}

export function StorageActivity() {
  const { t, i18n } = useLingui();
  const translate: TrMsg = msgTr(i18n);
  const params = useParams();
  const organizationSlug =
    typeof params["slug"] === "string" ? params["slug"] : "";
  const { organization } = useOrg();
  const organizationId = organization?.id;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [refreshing, setRefreshing] = useState(false);

  const { logs, pagination, isPending, error, refetch } = useStorageLogs({
    organizationSlug,
    organizationId,
    page,
    pageSize,
  });

  const hasMore = pagination?.hasMore ?? false;

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const result = await refetch();
      if (result.status === "error") {
        toast.error(t`Could not refresh activity`);
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <section
      aria-labelledby="storage-activity-heading"
      className="mt-10 space-y-4"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 shrink-0 space-y-1">
          <h2
            id="storage-activity-heading"
            className="text-foreground text-lg font-semibold tracking-tight"
          >
            {t`Activity`}
          </h2>
          <p className="text-muted-foreground text-sm">
            {t`When storage is connected, updated, disconnected, or imports change.`}
          </p>
        </div>
        <div className="flex shrink-0 justify-end">
          <Button
            variant="secondary"
            disabled={isPending || refreshing}
            loading={refreshing}
            onClick={refresh}
            text={t`Refresh`}
          />
        </div>
      </div>

      <div className="border-border overflow-hidden rounded-md border">
        {isPending ? (
          <div className="px-4 py-10">
            <div className="bg-muted mx-auto h-24 max-w-md animate-pulse rounded-lg" />
          </div>
        ) : error ? (
          <div className="text-destructive px-4 py-12 text-center text-sm leading-relaxed">
            {error instanceof Error
              ? error.message
              : t`Could not load storage activity.`}
          </div>
        ) : logs.length === 0 ? (
          <div className="text-muted-foreground px-4 py-12 text-center text-sm leading-relaxed">
            {t`No storage activity yet.`}
          </div>
        ) : (
          <>
            <ul className="divide-border divide-y">
              {logs.map((log) => (
                <LogItem key={log.id} log={log} translate={translate} />
              ))}
            </ul>

            <footer className="border-border border-t px-4 py-3">
              <OffsetPagination
                page={page}
                pageSize={pageSize}
                hasMore={hasMore}
                onPageChange={setPage}
                onPageSizeChange={(nextPageSize: number) => {
                  setPage(1);
                  setPageSize(nextPageSize);
                }}
              />
            </footer>
          </>
        )}
      </div>
    </section>
  );
}
