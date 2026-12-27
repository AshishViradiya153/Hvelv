import "server-only";

import { tinybird } from "@/lib/tinybird/client";
import {
  downloadEventSchema,
  type DownloadEventRow,
} from "@/lib/tinybird/downloadRows";

const recordDownloadEndpoint = tinybird.buildIngestEndpoint({
  datasource: "downloads__v1",
  event: downloadEventSchema,
  retryTransient: true,
});

export function ingestDownloadRows(rows: DownloadEventRow[]): Promise<void> {
  if (rows.length === 0) return Promise.resolve();
  return recordDownloadEndpoint(rows).then(() => undefined);
}
