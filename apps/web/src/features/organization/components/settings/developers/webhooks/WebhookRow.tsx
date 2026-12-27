"use client";

import { Plural, useLingui } from "@lingui/react/macro";

import { ChevronRight, Webhook } from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";

import { CardMetaDate } from "@/components/common/CardMetaDate";
import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import type { WebhookSummary } from "@/features/organization/hooks/webhooks/useWebhooks";

export function WebhookRow({
  webhook,
  href,
}: {
  webhook: WebhookSummary;
  href: string;
}) {
  const { t } = useLingui();
  const eventCount = webhook.operations.length;

  return (
    <li>
      <Link
        href={href}
        className="focus-visible:ring-primary/40 hover:bg-muted/30 group/open flex w-full items-center gap-3 px-4 py-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset"
      >
        <span
          className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-md"
          aria-hidden
        >
          <Webhook className="h-4.5 w-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="text-foreground block min-w-0 text-sm font-medium underline-offset-3 group-hover/open:underline group-hover/open:decoration-dotted">
              <ScrollText>{webhook.targetUrl}</ScrollText>
            </span>
          </span>
          <span className="text-muted-foreground block truncate text-xs">
            <Plural value={eventCount} one="# event" other="# events" />
            {webhook.hasSecret ? (
              <>
                <span aria-hidden> · </span>
                <span>{t`Secret set`}</span>
              </>
            ) : null}
            {webhook.disabledAt ? (
              <>
                <span aria-hidden> · </span>
                <span className="text-destructive font-medium">
                  {webhook.disabledReason === "AUTO_DISABLED"
                    ? t`Auto-disabled`
                    : t`Disabled`}
                </span>
              </>
            ) : null}
            <span aria-hidden> · </span>
            <CardMetaDate
              date={webhook.updatedAt}
              formatOptions={{
                month: "short",
                day: "numeric",
                year: "numeric",
              }}
            />
            {webhook.description ? (
              <>
                <span aria-hidden> · </span>
                <span className="truncate">{webhook.description}</span>
              </>
            ) : null}
          </span>
        </span>
        <ChevronRight className="text-muted-foreground h-4 w-4 shrink-0" />
      </Link>
    </li>
  );
}
