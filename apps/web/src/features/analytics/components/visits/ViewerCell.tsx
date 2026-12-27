"use client";

import { memo, useMemo } from "react";
import { useParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@hvelv/ui/components/avatar";
import { Badge } from "@hvelv/ui/components/badge";
import {
  Building2,
  CheckCircle2,
  Code,
  Database,
  Eye,
  FileText,
  Settings,
  User,
} from "@hvelv/ui/components/icons";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { InlineEditableText } from "@/components/common/InlineEditableText";
import { getViewerDisplayName, getViewerInitials } from "@/features/viewer";
import { getImageUrl } from "@/lib/storage/imageUrl";

interface ViewerCellProps {
  viewerName?: string | null | undefined;
  viewerEmail?: string | null | undefined;
  image?: string | null | undefined;
  isInternal?: boolean | undefined;
  dataRoomId?: string | null | undefined;
  isEmailVerified?: boolean | undefined;
  isAgreementAccepted?: boolean | undefined;
  align?: "left" | "center" | undefined;
  nameClassName?: string | undefined;
  actorType?: "USER" | "VIEWER" | "SYSTEM" | "API" | undefined;
  /** Contact id - name links to the contact page when present. */
  viewerId?: string | null | undefined;
  /** Defaults to the current route slug. */
  organizationSlug?: string | undefined;
  /** When provided, the name becomes inline-editable (and no longer links). */
  onRename?: ((nextValue: string) => void | Promise<void>) | undefined;
  renameDisabled?: boolean | undefined;
  renameAriaLabel?: string | undefined;
  /** Defaults to translated "Unknown". */
  emptyLabel?: string | undefined;
}

function ViewerCellComponent({
  viewerName,
  viewerEmail,
  image,
  isInternal,
  dataRoomId,
  isEmailVerified,
  isAgreementAccepted,
  align = "left",
  nameClassName,
  actorType,
  viewerId,
  organizationSlug,
  onRename,
  renameDisabled = false,
  renameAriaLabel,
  emptyLabel,
}: ViewerCellProps) {
  const { t } = useLingui();
  const params = useParams();
  const routeSlug =
    typeof params["slug"] === "string"
      ? params["slug"]
      : Array.isArray(params["slug"])
        ? (params["slug"][0] ?? null)
        : null;
  const slug = organizationSlug ?? routeSlug;
  const contactHref =
    !onRename && viewerId && slug
      ? `/organization/${slug}/contacts/${viewerId}`
      : null;
  const trimmedName = viewerName?.trim() || null;
  const trimmedEmail = viewerEmail?.trim() || null;
  const isUnknown = !trimmedName && !trimmedEmail;
  const unknownLabel = emptyLabel ?? t`Unknown`;

  const displayName = useMemo(
    () => getViewerDisplayName(trimmedName, trimmedEmail, unknownLabel),
    [trimmedName, trimmedEmail, unknownLabel],
  );

  const initials = useMemo(
    () => getViewerInitials(trimmedName, trimmedEmail),
    [trimmedName, trimmedEmail],
  );

  const actorIcon = useMemo(() => {
    if (!actorType) return null;
    switch (actorType) {
      case "USER":
        return { Icon: User, tooltip: t`User` };
      case "VIEWER":
        return { Icon: Eye, tooltip: t`Viewer` };
      case "SYSTEM":
        return { Icon: Settings, tooltip: t`System` };
      case "API":
        return { Icon: Code, tooltip: t`API` };
      default:
        return null;
    }
  }, [actorType, t]);

  const imageUrl = useMemo(() => (image ? getImageUrl(image) : null), [image]);

  const nameClasses = cn(
    "text-sm",
    isUnknown && "text-muted-foreground",
    !isUnknown && "text-foreground",
    contactHref &&
      "underline-offset-3 group-hover:underline group-hover:decoration-dotted",
    nameClassName,
  );

  const body = (
    <div
      className={cn(
        "flex w-full items-center gap-2",
        align === "center" && "justify-center",
      )}
    >
      <Avatar className="h-8 w-8">
        {imageUrl && !isUnknown && (
          <AvatarImage src={imageUrl || undefined} alt={displayName} />
        )}
        <AvatarFallback
          className="text-xs"
          aria-label={isUnknown ? unknownLabel : displayName}
        >
          {isUnknown ? <User className="h-4 w-4" aria-hidden /> : initials}
        </AvatarFallback>
      </Avatar>
      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          {onRename ? (
            <InlineEditableText
              value={trimmedName ?? ""}
              onCommit={onRename}
              disabled={renameDisabled}
              ariaLabel={renameAriaLabel}
              placeholder={unknownLabel}
              emptyDisplay={
                <span className="text-muted-foreground">{unknownLabel}</span>
              }
              className="min-w-0"
              buttonClassName={cn("text-sm font-medium", nameClassName)}
              inputClassName="h-7 w-full max-w-xs text-sm"
              editIconVisibility="hover"
              editIconClassName="h-3 w-3"
            />
          ) : (
            <span className={nameClasses}>{displayName}</span>
          )}
          {isInternal && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="secondary" className="h-4 px-1.5 text-xs">
                  <Building2 className="h-3 w-3" />
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t`Internal visitor`}</p>
              </TooltipContent>
            </Tooltip>
          )}
          {isAgreementAccepted && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="secondary" className="h-4 px-1.5 text-xs">
                  <FileText className="h-3 w-3" />
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t`Agreement accepted`}</p>
              </TooltipContent>
            </Tooltip>
          )}
          {dataRoomId && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="secondary" className="h-4 px-1.5 text-xs">
                  <Database className="h-3 w-3" />
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t`Viewed from dataroom`}</p>
              </TooltipContent>
            </Tooltip>
          )}
          {actorIcon && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="secondary" className="h-4 px-1.5 text-xs">
                  <actorIcon.Icon className="h-3 w-3" />
                </Badge>
              </TooltipTrigger>
              <TooltipContent>
                <p>{actorIcon.tooltip}</p>
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        {trimmedEmail && (
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground text-xs">
              {trimmedEmail}
            </span>
            {isEmailVerified && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Badge variant="secondary" className="h-4 px-1.5 text-xs">
                    <CheckCircle2 className="h-3 w-3" />
                  </Badge>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{t`Email verified`}</p>
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (!contactHref) return body;
  return (
    <Link
      href={contactHref}
      className="group block w-full"
      onClick={(e) => e.stopPropagation()}
    >
      {body}
    </Link>
  );
}

export const ViewerCell = memo(ViewerCellComponent);
ViewerCell.displayName = "ViewerCell";
