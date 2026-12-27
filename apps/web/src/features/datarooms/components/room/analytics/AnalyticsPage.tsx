"use client";

import { useLingui } from "@lingui/react/macro";
import { useQueryState } from "nuqs";

import { FileText, Users } from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@hvelv/ui/components/tabs";

import { TimeRangeFilter } from "@/components/common/TimeRangeFilter";
import { useTimeRange } from "@/features/analytics";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  groupAnalyticsTabParser,
  roomAnalyticsTabParser,
} from "@/lib/localization/nuqs";

import { MostVisitedTable } from "./MostVisitedTable";
import { RecentVisitsTable } from "./RecentVisitsTable";

interface AnalyticsPageProps {
  organizationSlug: string;
  dataroomId: string;
  /** Narrow to one viewer group's links (the group detail page). */
  groupId?: string | undefined;
}

export function AnalyticsPage({
  organizationSlug,
  dataroomId,
  groupId,
}: AnalyticsPageProps) {
  const { t } = useLingui();
  const timeZone = useResolvedTimezone();
  // The group page already uses `tab` for its own tabs.
  const [activeTab, setActiveTab] = useQueryState(
    groupId ? "analyticsTab" : "tab",
    groupId ? groupAnalyticsTabParser : roomAnalyticsTabParser,
  );
  const groupNote = groupId
    ? ` ${t`Only shows data for links in this group.`}`
    : "";
  const { timeRange, dateRange, setTimeRangeFilter } = useTimeRange();

  return (
    <div className="space-y-6">
      <Tabs
        value={activeTab}
        onValueChange={(value) =>
          void setActiveTab(value as "documents" | "visits")
        }
        className="w-full"
      >
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="documents">
              <FileText className="h-4 w-4" />
              <span>{t`Most Visited Documents`}</span>
              <span
                role="presentation"
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <InfoIcon
                  as="span"
                  content={`${t`View analytics for documents sorted by the number of views, including visitor counts, downloads, and average time spent.`}${groupNote}`}
                  size={14}
                  className="ml-0.5"
                />
              </span>
            </TabsTrigger>
            <TabsTrigger value="visits">
              <Users className="h-4 w-4" />
              <span>{t`Recent Visits`}</span>
              <span
                role="presentation"
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <InfoIcon
                  as="span"
                  content={`${t`View information about recent visit sessions, including which viewers accessed the dataroom, documents visited, and download activity.`}${groupNote}`}
                  size={14}
                  className="ml-0.5"
                />
              </span>
            </TabsTrigger>
          </TabsList>
          <TimeRangeFilter
            timeZone={timeZone}
            value={timeRange}
            dateRange={dateRange}
            onChange={setTimeRangeFilter}
          />
        </div>

        <TabsContent value="documents" className="mt-6">
          <MostVisitedTable
            organizationSlug={organizationSlug}
            dataroomId={dataroomId}
            groupId={groupId}
            startDate={dateRange.from}
            endDate={dateRange.to}
          />
        </TabsContent>

        <TabsContent value="visits" className="mt-6">
          <RecentVisitsTable
            organizationSlug={organizationSlug}
            dataroomId={dataroomId}
            groupId={groupId}
            startDate={dateRange.from}
            endDate={dateRange.to}
            liveUpdates={timeRange !== "custom"}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
