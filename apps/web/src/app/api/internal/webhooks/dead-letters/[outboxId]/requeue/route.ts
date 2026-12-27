import type { NextRequest } from "next/server";

import {
  actorFromApiKey,
  withGateway,
  type ApiKeyContext,
} from "@/features/auth/server";
import { requeueDeadLetterHandler } from "@/lib/api/handlers/webhooks/deadLetterHandlers";
import type { RouteParams } from "@/lib/api/routeParams";

export const POST = withGateway(
  async (request: NextRequest, context: ApiKeyContext, params: RouteParams) =>
    requeueDeadLetterHandler(request, actorFromApiKey(context), params),
  {
    endpoint: "POST /v1/webhooks/dead-letters/:outboxId/requeue",
    bucket: "webhooks",
    requireIdempotencyKey: true,
  },
);
