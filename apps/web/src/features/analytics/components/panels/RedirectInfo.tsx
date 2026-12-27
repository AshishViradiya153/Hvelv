"use client";

import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { ExternalLink, Link2 } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { FormattedDateTime } from "@/components/common/FormattedDateTime";
import type { LinkClick } from "@/features/analytics/hooks/query/visits/useViewLinkClicks";
import { getDocumentTypeFlags } from "@/features/analytics/shared/utils/analytics.ts";
import { isSafeLinkHref } from "@/features/viewer";

interface RedirectInfoProps {
  linkClicks: LinkClick[] | null | undefined;
  error?: Error | null | undefined;
  loading?: boolean | undefined;
  documentType?: string | null | undefined;
  documentContentType?: string | null | undefined;
  sheetNames?: string[] | null | undefined;
}

export function RedirectInfo({
  linkClicks,
  error,
  loading = false,
  documentType,
  documentContentType,
  sheetNames,
}: RedirectInfoProps) {
  const { t } = useLingui();
  const documentTypeFlags = getDocumentTypeFlags(
    documentType,
    documentContentType,
  );
  const { isSpreadsheet, isLink } = documentTypeFlags;
  const sectionTitle = isLink ? t`Link opened` : t`Hyperlinks clicked`;

  if (!loading && !error && (!linkClicks || linkClicks.length === 0)) {
    return null;
  }

  return (
    <div className="space-y-2" aria-busy={loading || undefined}>
      <h5 className="text-foreground text-sm font-medium">
        {sectionTitle}
        {!loading && linkClicks?.length ? ` (${linkClicks.length})` : null}
      </h5>
      {loading ? (
        <div className="space-y-1">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : error ? (
        <div className="text-muted-foreground text-sm">
          {t`Failed to load hyperlink click data`}
        </div>
      ) : (
        <div>
          {linkClicks?.map((click) => {
            const safeHref = isSafeLinkHref(click.redirectUrl)
              ? click.redirectUrl
              : undefined;
            let domain: string;
            let fullUrl: string;
            try {
              const redirectUrlObj = new URL(click.redirectUrl);
              domain = redirectUrlObj.hostname;
              fullUrl = click.redirectUrl;
            } catch {
              domain = click.redirectUrl;
              fullUrl = click.redirectUrl;
            }

            const displayUrl =
              domain.length > 35 ? `${domain.substring(0, 32)}...` : domain;

            return (
              <div
                key={click.id}
                className="group hover:bg-muted/50 flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors"
              >
                <Link2 className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <a
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground min-w-0 flex-1 truncate text-sm underline-offset-3 hover:underline hover:decoration-dotted"
                    >
                      {displayUrl}
                    </a>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-md">
                    <div className="space-y-2">
                      <div>
                        <div className="font-semibold">{t`Opened URL`}</div>
                        <div className="text-sm break-all">{fullUrl}</div>
                      </div>
                      {click.href !== click.redirectUrl && (
                        <div>
                          <div className="font-semibold">
                            {t`Original Link`}
                          </div>
                          <div className="text-sm break-all">{click.href}</div>
                        </div>
                      )}
                    </div>
                  </TooltipContent>
                </Tooltip>
                <div className="flex shrink-0 items-center gap-1.5">
                  {click.pageNumber &&
                    !isLink &&
                    (() => {
                      const pageNumber = parseInt(click.pageNumber, 10);
                      const hasSheetNames =
                        isSpreadsheet && sheetNames && sheetNames.length > 0;
                      const sheetName =
                        hasSheetNames &&
                        pageNumber > 0 &&
                        pageNumber <= sheetNames.length
                          ? sheetNames[pageNumber - 1]
                          : null;

                      return (
                        <Badge variant="secondary" size="xs">
                          {sheetName || `P${click.pageNumber}`}
                        </Badge>
                      );
                    })()}
                  {click.versionNumber && (
                    <Badge variant="secondary" size="xs">
                      v{click.versionNumber}
                    </Badge>
                  )}
                  <FormattedDateTime
                    date={new Date(click.timestamp)}
                    className="text-muted-foreground text-xs"
                  />
                  <ExternalLink className="text-muted-foreground group-hover:text-muted-foreground h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
