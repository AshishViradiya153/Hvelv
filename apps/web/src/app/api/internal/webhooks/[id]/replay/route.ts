import type { NextRequest } from "next/server";

import {
  actorFromApiKey,
  withGateway,
  type ApiKeyContext,
} from "@/features/auth/server";
import { replayWebhookHandler } from "@/lib/api/handlers/webhooks/deadLetterHandlers";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export const POST = withGateway(
  async (request: NextRequest, context: ApiKeyContext, params: RouteParams) =>
    replayWebhookHandler(request, actorFromApiKey(context), {
      ...params,
      webhookId: routeParam(params, "id"),
    }),
  {
    endpoint: "POST /v1/webhooks/:id/replay",
    bucket: "webhooks",
    requireIdempotencyKey: true,
  },
);
