import "server-only";

import { cache } from "react";

import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import { dataroomOverviewMetricsPipe } from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

export interface DataroomOverviewMetrics {
  totalViews: number;
  uniqueViewers: number;
  documentsViewed: number;
  downloads: number;
}

export interface OverviewMetricsOptions {
  dataroomId: string;
  organizationId: string;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  groupId?: string | undefined;
  verifiedOnly?: boolean | undefined;
}

const _getOverviewMetrics = async ({
  dataroomId,
  organizationId,
  startDate,
  endDate,
  groupId,
  verifiedOnly,
}: OverviewMetricsOptions): Promise<DataroomOverviewMetrics> => {
  const pipe = dataroomOverviewMetricsPipe;

  const startIso = startDate ? formatDateForTinybird(startDate) : undefined;
  const endIso = endDate ? formatDateForTinybird(endDate) : undefined;

  const result = await runPipe(
    "dataroomOverviewMetrics",
    pipe({
      organizationId,
      dataroomId,
      ...(startIso && { start: startIso }),
      ...(endIso && { end: endIso }),
      ...(groupId && { groupId }),
      ...(verifiedOnly && { verifiedOnly }),
    }),
  );

  const row = result.data[0];
  return {
    totalViews: row?.totalViews ?? 0,
    uniqueViewers: row?.uniqueViewers ?? 0,
    documentsViewed: row?.documentsViewed ?? 0,
    downloads: row?.downloads ?? 0,
  };
};

export const getOverviewMetrics = cache(_getOverviewMetrics);
