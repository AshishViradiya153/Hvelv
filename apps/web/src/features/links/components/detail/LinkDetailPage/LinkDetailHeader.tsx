"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Trans, useLingui } from "@lingui/react/macro";

import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import { ArrowLeftIcon, Users } from "@hvelv/ui/components/icons";

import { InlineEditableText } from "@/components/common/InlineEditableText";
import { InlineAttachedTags } from "@/features/tags";
import { LINK_TYPE } from "@/lib/constants/linkTypes";
import { roomUrlBySlug } from "@/lib/utils/routes/dataroomRoutes";
import { getOrgDocDetailUrl } from "@/lib/utils/routes/orgDocumentsRoutes";

import type { useLinkDetailPage } from "./useLinkDetailPage";

interface LinkDetailHeaderProps {
  page: ReturnType<typeof useLinkDetailPage>;
  link?: NonNullable<ReturnType<typeof useLinkDetailPage>["link"]> | undefined;
  isLoading?: boolean | undefined;
}

export function LinkDetailHeader({
  page,
  link,
  isLoading = false,
}: LinkDetailHeaderProps) {
  const { isRenaming, saveLinkName, isExpired, handleOpenAssignTags } = page;
  const isGroupLink = link?.audienceType === "GROUP" || Boolean(link?.groupId);
  const { organizationSlug } = page;
  const { t } = useLingui();

  const backHref = useMemo(() => {
    if (!link) return `/organization/${organizationSlug}`;
    if (link.linkType === LINK_TYPE.FILE_REQUEST_LINK) {
      return `/organization/${organizationSlug}/file-requests`;
    }
    if (link.document) {
      return getOrgDocDetailUrl(organizationSlug, link.document.id);
    }
    if (link.dataroom) {
      return roomUrlBySlug(organizationSlug, link.dataroom.id);
    }
    return `/organization/${organizationSlug}`;
  }, [link, organizationSlug]);

  const showLink = !isLoading && Boolean(link);

  return (
    <div className="flex w-full min-w-0 flex-col gap-1">
      <div
        className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2"
        aria-busy={isLoading || undefined}
      >
        <Button
          asChild={!isLoading}
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          disabled={isLoading}
          aria-label={t`Go back to document`}
          tooltip={t`Go back to document`}
          icon={<ArrowLeftIcon className="size-4" />}
        >
          {isLoading ? null : (
            <Link href={backHref}>
              <ArrowLeftIcon className="size-4" />
            </Link>
          )}
        </Button>
        <InlineEditableText
          value={link?.name ?? ""}
          disabled={isLoading || isRenaming || Boolean(link?.isArchived)}
          ariaLabel={t`Rename link`}
          placeholder={t`Untitled Link`}
          emptyCommitValue=""
          className="min-w-0"
          buttonClassName="px-1 py-0.5 text-base leading-snug sm:text-xl sm:leading-normal"
          textClassName="line-clamp-2 break-words"
          inputClassName="h-8 w-full max-w-md"
          editIconClassName="h-4 w-4"
          onCommit={saveLinkName}
        />
        {showLink && link ? (
          <>
            {!link.isActive && (
              <Badge variant="outline" size="xs">
                <Trans>Inactive</Trans>
              </Badge>
            )}
            {link.isArchived && (
              <Badge variant="secondary" size="xs">
                <Trans>Archived</Trans>
              </Badge>
            )}
            {isExpired && (
              <Badge variant="destructive" size="xs">
                <Trans>Expired</Trans>
              </Badge>
            )}
            {isGroupLink && link.group && (
              <Badge
                variant="outline"
                className="bg-primary/10 text-primary border-primary/20 flex items-center gap-1"
                size="xs"
              >
                <Users className="h-3 w-3" />
                {link.group.name}
              </Badge>
            )}
          </>
        ) : null}
      </div>
      <div
        className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5"
        aria-busy={isLoading || undefined}
      >
        {showLink || isLoading ? (
          <InlineAttachedTags
            tags={link?.tags ?? []}
            disabled={isLoading}
            onAssignTags={handleOpenAssignTags}
          />
        ) : null}
      </div>
    </div>
  );
}
