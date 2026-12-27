import "server-only";

import {
  actorFromApiKey,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import type { ApiKeyContext } from "@/features/auth/server/api-key/types";
import type { RouteParams } from "@/lib/api/routeParams";

export interface AnalyticsExportArgs {
  organizationId: string;
  organizationTimezone: string | null;
  actor: ApiActor;
}

export interface ExportInput extends RouteParams {
  id: string;
}

export function bearerAnalyticsArgs(
  context: ApiKeyContext,
): AnalyticsExportArgs {
  const actor = actorFromApiKey(context);
  return {
    organizationId: context.organizationId,
    organizationTimezone: context.organization.timezone,
    actor,
  };
}
