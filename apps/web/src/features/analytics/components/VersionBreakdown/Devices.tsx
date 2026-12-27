"use client";

import type { ReactNode } from "react";

import { Globe, Layers, Monitor } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import type {
  BreakdownSlice,
  DeviceBreakdown,
} from "@/features/analytics/schemas/deviceBreakdown";
import { requestErrorMessage } from "@/lib/api/clientErrors";

import {
  BreakdownRow,
  BROWSER_GAUGE_COLORS,
  DEVICE_GAUGE_COLORS,
  DeviceGauge,
  getBrowserIcon,
  getDeviceIcon,
  getOSIcon,
  OS_GAUGE_COLORS,
} from "../DeviceBreakdown";
import { EmptyState } from "../EmptyState";
import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";

const ROW_ICON_CLASS = "size-4 shrink-0";
const DEVICE_ICON_CLASS = "size-4 shrink-0 text-muted-foreground";
const HEADER_ICON_CLASS = "size-4 shrink-0 text-muted-foreground";

function ColumnHeader({ subject, views }: { subject: string; views: string }) {
  return (
    <div className="text-muted-foreground flex items-center gap-2 text-xs">
      <span className="min-w-0 flex-1 truncate">{subject}</span>
      <span className="w-14 shrink-0 text-right">{views}</span>
      <span className="w-14 shrink-0 text-right">%</span>
    </div>
  );
}

function BreakdownTable({
  subject,
  views,
  children,
}: {
  subject: string;
  views: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-2">
      <ColumnHeader subject={subject} views={views} />
      <div className="mt-1">{children}</div>
    </div>
  );
}

function DeviceRows({
  items,
  loading = false,
}: {
  items: BreakdownSlice[];
  loading?: boolean | undefined;
}) {
  return (
    <div>
      {items.map((item) => (
        <BreakdownRow
          key={item.key}
          icon={getDeviceIcon(item.key, DEVICE_ICON_CLASS)}
          label={item.label}
          count={item.count}
          pct={item.pct}
          dotColor={DEVICE_GAUGE_COLORS[item.key]}
          loading={loading}
        />
      ))}
    </div>
  );
}

function OSRows({
  items,
  loading = false,
}: {
  items: BreakdownSlice[];
  loading?: boolean | undefined;
}) {
  return (
    <div>
      {items.map((item) => (
        <BreakdownRow
          key={item.key}
          icon={getOSIcon(item.key, ROW_ICON_CLASS)}
          label={item.label}
          count={item.count}
          pct={item.pct}
          dotColor={OS_GAUGE_COLORS[item.key]}
          loading={loading}
        />
      ))}
    </div>
  );
}

function BrowserRows({
  items,
  loading = false,
}: {
  items: BreakdownSlice[];
  loading?: boolean | undefined;
}) {
  return (
    <div>
      {items.map((item) => (
        <BreakdownRow
          key={item.key}
          icon={getBrowserIcon(item.key, ROW_ICON_CLASS)}
          label={item.label}
          count={item.count}
          pct={item.pct}
          dotColor={BROWSER_GAUGE_COLORS[item.key]}
          loading={loading}
        />
      ))}
    </div>
  );
}

function BreakdownColumn({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-background flex min-w-0 flex-col gap-3 p-4">
      <h3 className="text-foreground flex items-center gap-2 text-sm leading-none font-semibold">
        {icon}
        {title}
      </h3>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Devices({
  breakdown,
  isPending,
  isFetching = false,
  error,
}: {
  breakdown: DeviceBreakdown;
  isPending: boolean;
  isFetching?: boolean | undefined;
  error: Error | null;
}) {
  const messages = useAnalyticsChartMessages();

  return (
    <div
      aria-busy={isPending || isFetching || undefined}
      className={cn(
        "bg-border grid grid-cols-1 gap-px lg:grid-cols-3",
        isFetching && !isPending && "opacity-70",
      )}
    >
      <BreakdownColumn
        title={messages.devices}
        icon={<Monitor className={HEADER_ICON_CLASS} aria-hidden />}
      >
        {isPending ? (
          <>
            <DeviceGauge
              items={[]}
              total={0}
              totalLabel={messages.views}
              label={messages.devices}
            />
            <BreakdownTable subject={messages.devices} views={messages.views}>
              <DeviceRows items={breakdown.devices} loading />
            </BreakdownTable>
          </>
        ) : error ? (
          <EmptyState
            message={requestErrorMessage(error, messages.errorLoadingData)}
          />
        ) : (
          <>
            <DeviceGauge
              items={breakdown.devices}
              total={breakdown.total}
              totalLabel={messages.views}
              label={messages.devices}
            />
            <BreakdownTable subject={messages.devices} views={messages.views}>
              <DeviceRows items={breakdown.devices} />
            </BreakdownTable>
          </>
        )}
      </BreakdownColumn>

      <BreakdownColumn
        title={messages.operatingSystems}
        icon={<Layers className={HEADER_ICON_CLASS} aria-hidden />}
      >
        {isPending ? (
          <>
            <DeviceGauge
              items={[]}
              total={0}
              totalLabel={messages.views}
              colorMap={OS_GAUGE_COLORS}
              label={messages.operatingSystems}
            />
            <BreakdownTable
              subject={messages.operatingSystems}
              views={messages.views}
            >
              <OSRows items={breakdown.operatingSystems} loading />
            </BreakdownTable>
          </>
        ) : error ? (
          <EmptyState
            message={requestErrorMessage(error, messages.errorLoadingData)}
          />
        ) : (
          <>
            <DeviceGauge
              items={breakdown.operatingSystems}
              total={breakdown.total}
              totalLabel={messages.views}
              colorMap={OS_GAUGE_COLORS}
              label={messages.operatingSystems}
            />
            <BreakdownTable
              subject={messages.operatingSystems}
              views={messages.views}
            >
              <OSRows items={breakdown.operatingSystems} />
            </BreakdownTable>
          </>
        )}
      </BreakdownColumn>

      <BreakdownColumn
        title={messages.browsers}
        icon={<Globe className={HEADER_ICON_CLASS} aria-hidden />}
      >
        {isPending ? (
          <>
            <DeviceGauge
              items={[]}
              total={0}
              totalLabel={messages.views}
              colorMap={BROWSER_GAUGE_COLORS}
              label={messages.browsers}
            />
            <BreakdownTable subject={messages.browsers} views={messages.views}>
              <BrowserRows items={breakdown.browsers} loading />
            </BreakdownTable>
          </>
        ) : error ? (
          <EmptyState
            message={requestErrorMessage(error, messages.errorLoadingData)}
          />
        ) : (
          <>
            <DeviceGauge
              items={breakdown.browsers}
              total={breakdown.total}
              totalLabel={messages.views}
              colorMap={BROWSER_GAUGE_COLORS}
              label={messages.browsers}
            />
            <BreakdownTable subject={messages.browsers} views={messages.views}>
              <BrowserRows items={breakdown.browsers} />
            </BreakdownTable>
          </>
        )}
      </BreakdownColumn>
    </div>
  );
}
