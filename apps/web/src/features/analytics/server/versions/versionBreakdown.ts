import "server-only";

import type { VersionBreakdown } from "@/features/analytics/schemas/versionBreakdown";
import { aggregateDeviceBreakdown } from "@/features/analytics/server/versions/aggregateDeviceBreakdown";
import {
  fetchVersionBreakdownRows,
  type VersionBreakdownInput,
} from "@/features/analytics/server/versions/breakdown";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { getVersionDeviceBreakdown as fetchVersionDeviceBreakdown } from "@/lib/tinybird/pipes";

export async function versionBreakdown(
  input: VersionBreakdownInput,
): Promise<VersionBreakdown> {
  const rows = await fetchVersionBreakdownRows(input, (params) =>
    fetchVersionDeviceBreakdown(params),
  );

  return aggregateDeviceBreakdown(rows, await serverMsgTranslator());
}
