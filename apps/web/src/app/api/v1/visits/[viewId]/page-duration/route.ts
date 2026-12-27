import "server-only";

import { withGateway } from "@/features/auth/server";
import { createViewTrackPipeHandlerV1 } from "@/lib/api/visitAnalyticsHandlers";
import { getViewPageDuration } from "@/lib/tinybird/pipes";

export const GET = withGateway(
  createViewTrackPipeHandlerV1(getViewPageDuration),
  {
    endpoint: "GET /v1/visits/:viewId/page-duration",
    bucket: "analytics",
  },
);
