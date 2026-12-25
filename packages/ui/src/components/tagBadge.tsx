"use client";

import { memo, type MouseEvent as ReactMouseEvent } from "react";

import { getTagBadgeAppearance } from "@hvelv/ui/lib/tagColor";
import { cn } from "@hvelv/ui/lib/utils";

import { TagColorDot } from "./tagColorDot";

type TagBadgeSize = "sm" | "md";

interface TagBadgeProps {
  readonly id: string;
  readonly name: string;
  readonly color: string | null;
  readonly showColor?: boolean | undefined;
  readonly isFiltered?: boolean | undefined;
  readonly onClick?:
    ((e: ReactMouseEvent<HTMLButtonElement>) => void) | undefined;
  readonly className?: string | undefined;
  readonly size?: TagBadgeSize | undefined;
  readonly title?: string | undefined;
}

const sizeClasses: Record<TagBadgeSize, string> = {
  sm: "h-5 max-w-[132px] gap-1 px-1.5 text-[11px] leading-none",
  md: "h-6 max-w-[168px] gap-1.5 px-2 text-xs leading-none",
};

const neutralBadgeClassName =
  "border-border bg-background text-foreground border shadow-none";

function TagBadgeComponent({
  id,
  name,
  color,
  showColor = true,
  isFiltered = false,
  onClick,
  className,
  size = "sm",
  title,
}: TagBadgeProps) {
  const appearance = showColor
    ? getTagBadgeAppearance(color, { active: isFiltered })
    : null;
  const colorClassName = appearance?.className ?? neutralBadgeClassName;
  const style = appearance?.style;
  const interactive = Boolean(onClick);

  const content = (
    <>
      {showColor ? (
        <TagColorDot color={color} size={size === "md" ? "md" : "sm"} />
      ) : null}
      <span className="min-w-0 truncate font-medium">{name}</span>
    </>
  );

  const sharedClassName = cn(
    "inline-flex shrink-0 items-center rounded-[4px] border transition-[filter,box-shadow,background-color] duration-150",
    sizeClasses[size],
    colorClassName,
    interactive &&
      "cursor-pointer hover:brightness-[0.94] active:brightness-[0.88] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/80 focus-visible:ring-offset-1",
    isFiltered && "font-semibold",
    className,
  );

  if (interactive) {
    return (
      <button
        type="button"
        data-tag-id={id}
        className={sharedClassName}
        style={style}
        onClick={onClick}
        aria-pressed={isFiltered}
        aria-label={title ?? name}
        title={title ?? name}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      data-tag-id={id}
      className={sharedClassName}
      style={style}
      title={title ?? name}
    >
      {content}
    </span>
  );
}

interface TagBadgeOverflowProps {
  readonly count: number;
  readonly className?: string | undefined;
  readonly size?: TagBadgeSize | undefined;
}

function TagBadgeOverflowComponent({
  count,
  className,
  size = "sm",
}: TagBadgeOverflowProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[4px] border border-transparent font-medium tabular-nums",
        "bg-foreground/[0.06] text-muted-foreground transition-colors",
        sizeClasses[size],
        className,
      )}
      aria-hidden
    >
      +{count}
    </span>
  );
}

export const TagBadge = memo(TagBadgeComponent);
TagBadge.displayName = "TagBadge";

export const TagBadgeOverflow = memo(TagBadgeOverflowComponent);
TagBadgeOverflow.displayName = "TagBadgeOverflow";

export type { TagBadgeOverflowProps, TagBadgeProps, TagBadgeSize };
