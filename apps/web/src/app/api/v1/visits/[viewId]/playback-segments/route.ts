import "server-only";

import { withGateway } from "@/features/auth/server";
import { createViewTrackPipeHandlerV1 } from "@/lib/api/visitAnalyticsHandlers";
import { getVideoPlaybackSegments } from "@/lib/tinybird/pipes";

export const GET = withGateway(
  createViewTrackPipeHandlerV1(getVideoPlaybackSegments),
  {
    endpoint: "GET /v1/visits/:viewId/playback-segments",
    bucket: "analytics",
  },
);
