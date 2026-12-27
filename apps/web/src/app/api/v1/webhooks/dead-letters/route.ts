import type { NextRequest } from "next/server";

import {
  actorFromApiKey,
  withGateway,
  type ApiKeyContext,
} from "@/features/auth/server";
import { listDeadLettersHandler } from "@/lib/api/handlers/webhooks/deadLetterHandlers";

export const GET = withGateway(
  async (request: NextRequest, context: ApiKeyContext) =>
    listDeadLettersHandler(request, actorFromApiKey(context)),
  {
    endpoint: "GET /v1/webhooks/dead-letters",
    bucket: "webhooks",
  },
);
