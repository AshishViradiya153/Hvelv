import { memo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { BarChart3, Check, Link2 } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { Switch } from "@hvelv/ui/components/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { ExpandRowCell } from "@/components/common/ExpandRowCell";
import {
  CollectVisitsTable,
  useLinkVisits,
  useTimeRange,
  useVisitParams,
} from "@/features/analytics";
import {
  useResetPageBeyondCount,
  useServedPage,
  useVerifiedFilterKey,
} from "@/features/content";
import { RecentVisitsTable } from "@/features/datarooms";
import type { Link } from "@/features/links/hooks/useLinks";
import { linkVerifiedKey, lvKeys } from "@/lib/constants/tableQueryKeys";

import { LinkVisitsTable } from "./LinkVisitsTable";

export const LinkCell = memo(
  ({
    link,
    linkUrl,
    isCopied,
    onCopy,
    disabled = false,
  }: {
    link: Link;
    linkUrl: string;
    isCopied: boolean;
    onCopy: (link: Link, event: React.MouseEvent) => void;
    disabled?: boolean | undefined;
  }) => {
    const { t } = useLingui();
    const [isHovered, setIsHovered] = useState(false);
    const isInactive = !link.isActive;
    const isUnavailable = disabled || isInactive;

    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            onClick={(e) => {
              if (isUnavailable) return;
              onCopy(link, e);
            }}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            disabled={isUnavailable}
            className="group inline-flex items-center gap-2 disabled:cursor-not-allowed"
          >
            <Badge
              variant="outline"
              className="group-hover:bg-muted group-hover:border-foreground-muted relative flex w-full max-w-[260px] items-center gap-1.5 p-1.5 font-mono text-xs transition-colors"
            >
              {isCopied ? (
                <Check className="text-primary h-3 w-3 shrink-0" />
              ) : (
                <Link2 className="text-muted-foreground group-hover:text-foreground h-3 w-3 shrink-0 transition-colors" />
              )}
              <span className="min-w-0 flex-1 truncate">{linkUrl}</span>
              {isCopied && (
                <span className="mask-fade-from-left bg-background/80 text-primary shadow-warning/30 absolute right-0 flex h-full items-center justify-center rounded-2xl pr-2 pl-6 whitespace-nowrap shadow-2xl backdrop-blur-sm">
                  {t`Copied!`}
                </span>
              )}
              {!isCopied && isUnavailable && (
                <span className="bg-background text-muted-foreground absolute inset-0 z-50 flex h-full w-full items-center justify-center rounded-2xl shadow-2xl">
                  {disabled ? t`Archived data room` : t`Inactive link`}
                </span>
              )}
              {!isCopied && !isUnavailable && isHovered && (
                <span className="mask-fade-from-left bg-background/80 text-primary absolute right-0 flex h-full items-center justify-center rounded-2xl pr-2 pl-10 whitespace-nowrap shadow-2xl backdrop-blur-sm">
                  {t`Click to copy link`}
                </span>
              )}
            </Badge>
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-[420px] font-mono text-xs break-all">
          {linkUrl}
        </TooltipContent>
      </Tooltip>
    );
  },
);

LinkCell.displayName = "LinkCell";

export const LinkDisabledSwitch = memo(
  ({
    link,
    onToggle,
    disabled,
  }: {
    link: Link;
    onToggle: (link: Link, isActive: boolean) => void;
    disabled: boolean;
  }) => {
    const { t } = useLingui();
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="flex items-center">
            <Switch
              checked={!link.isActive}
              onCheckedChange={(checked) => onToggle(link, !checked)}
              disabled={disabled}
              className="data-[state=checked]:bg-primary"
            />
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p>{link.isActive ? t`Deactivate link` : t`Activate link`}</p>
        </TooltipContent>
      </Tooltip>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.link.isActive === nextProps.link.isActive &&
      prevProps.link.id === nextProps.link.id &&
      prevProps.disabled === nextProps.disabled
    );
  },
);

LinkDisabledSwitch.displayName = "LinkDisabledSwitch";

export const ExpandedLinkVisits = memo(function ExpandedLinkVisits({
  linkId,
  organizationSlug,
  organizationId,
  dataRoomId,
  groupId,
  fileRequestMode = false,
  documentType,
}: {
  linkId: string;
  organizationSlug: string;
  organizationId?: string | undefined;
  dataRoomId?: string | undefined;
  groupId?: string | undefined;
  fileRequestMode?: boolean | undefined;
  documentType?: string | null | undefined;
}) {
  const { dateRange } = useTimeRange();

  if (fileRequestMode) {
    return (
      <CollectVisitsTable
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        linkId={linkId}
        showHeader={false}
      />
    );
  }

  if (dataRoomId) {
    return (
      <RecentVisitsTable
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        dataroomId={dataRoomId}
        groupId={groupId}
        linkId={linkId}
        startDate={dateRange.from}
        endDate={dateRange.to}
        embedded
      />
    );
  }

  return (
    <DocumentLinkVisits
      linkId={linkId}
      organizationSlug={organizationSlug}
      organizationId={organizationId}
      documentType={documentType}
    />
  );
});

const DocumentLinkVisits = memo(function DocumentLinkVisits({
  linkId,
  organizationSlug,
  organizationId,
  documentType,
}: {
  linkId: string;
  organizationSlug: string;
  organizationId?: string | undefined;
  documentType?: string | null | undefined;
}) {
  const { t } = useLingui();
  const queryKeys = lvKeys(linkId);
  const pageKey = queryKeys.page;
  const verifiedKey = linkVerifiedKey(linkId);
  const { page, setPage, perPage, viewer } = useVisitParams(queryKeys);
  const verifiedFilter = useVerifiedFilterKey(verifiedKey, pageKey);

  const {
    visits,
    total,
    pageCount,
    servedPage,
    isPlaceholderData,
    hasMultipleDocuments,
    isPending,
    isFetching,
    error,
    refetch,
  } = useLinkVisits({
    organizationSlug,
    organizationId,
    linkId,
    page,
    perPage,
    viewer,
    verifiedOnly: verifiedFilter.isActive,
    verifiedParamKey: verifiedKey,
    refreshInterval: 10000,
  });

  // The page the server served, not the one that was asked for: the offset
  // window is shared, so a page past it does not exist.
  useServedPage(servedPage, page, setPage, isPlaceholderData);
  useResetPageBeyondCount(page, pageCount, setPage, undefined, {
    enabled: !isPending,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-foreground text-sm font-medium">
          {t`Visits`}{" "}
          {isPending ? (
            <Skeleton className="inline-block h-4 w-8 align-middle" />
          ) : (
            `(${total})`
          )}
        </h4>
      </div>
      <LinkVisitsTable
        visits={visits}
        pageCount={pageCount}
        perPage={perPage}
        linkId={linkId}
        organizationSlug={organizationSlug}
        organizationId={organizationId}
        verifiedFilter={verifiedFilter}
        hasMultipleDocuments={hasMultipleDocuments}
        documentType={documentType}
        isPending={isPending}
        isFetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
      />
    </div>
  );
});

interface ViewsCellProps {
  isExpanded: boolean;
  count: number;
  invitationCount: number;
  onToggleExpand: (e: React.MouseEvent) => void;
}

export function ViewsCell({
  isExpanded,
  count,
  invitationCount,
  onToggleExpand,
}: ViewsCellProps) {
  const { t } = useLingui();
  const canExpand = count > 0 || invitationCount > 0;

  return (
    <div className="flex w-full items-center justify-center gap-2">
      <div className="flex flex-col items-center gap-0.5">
        <div className="flex items-center gap-1.5">
          <BarChart3 className="text-muted-foreground h-3.5 w-3.5 shrink-0" />
          <span className="text-foreground font-medium">{count}</span>
        </div>
        <span className="text-muted-foreground text-xs">{t`views`}</span>
      </div>
      {canExpand && (
        <ExpandRowCell
          isExpanded={isExpanded}
          canExpand={canExpand}
          onToggle={onToggleExpand}
        />
      )}
    </div>
  );
}
