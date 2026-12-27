"use client";

import { ChevronRight, Webhook } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import type { WebhookSummary } from "@/features/organization/hooks/webhooks/useWebhooks";
import { devWhEditUrl } from "@/lib/utils/routes/settingsRoutes";

import { WebhookRow } from "./WebhookRow";

export function WebhooksList({
  webhooks,
  organizationSlug,
  isLoading = false,
}: {
  webhooks: WebhookSummary[];
  organizationSlug: string;
  isLoading?: boolean | undefined;
}) {
  return (
    <ul
      className="divide-border border-border divide-y overflow-hidden rounded-lg border"
      aria-busy={isLoading || undefined}
    >
      {isLoading
        ? Array.from({ length: 3 }).map((_, index) => (
            <li key={`webhook-row-skeleton-${index}`}>
              <Link
                href="#"
                aria-disabled="true"
                aria-busy="true"
                tabIndex={-1}
                onClick={(event) => event.preventDefault()}
                className="group/open pointer-events-none flex w-full items-center gap-3 px-4 py-3 text-left opacity-70"
              >
                <span
                  className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md"
                  aria-hidden
                >
                  <Webhook className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-20" />
                </span>
                <ChevronRight className="text-muted-foreground h-4 w-4 shrink-0" />
              </Link>
            </li>
          ))
        : webhooks.map((webhook) => (
            <WebhookRow
              key={webhook.id}
              webhook={webhook}
              href={devWhEditUrl(organizationSlug, webhook.id)}
            />
          ))}
    </ul>
  );
}
