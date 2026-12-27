"use client";

import type { MouseEvent, ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Plus, Tag } from "@hvelv/ui/components/icons";
import { TagBadge, TagBadgeOverflow } from "@hvelv/ui/components/tagBadge";
import { cn } from "@hvelv/ui/lib/utils";

import type { TagOption } from "@/features/tags/client";

type AttachedTagChipProps = {
  tag: TagOption;
  isActive?: boolean | undefined;
  onClick?: ((e: MouseEvent<HTMLButtonElement>) => void) | undefined;
  title?: string | undefined;
  className?: string | undefined;
};

export function AttachedTagChip({
  tag,
  isActive = false,
  onClick,
  title,
  className,
}: AttachedTagChipProps) {
  return (
    <TagBadge
      id={tag.id}
      name={tag.name}
      color={tag.color ?? null}
      isFiltered={isActive}
      title={title ?? tag.name}
      className={className}
      size="sm"
      onClick={
        onClick
          ? (e) => {
              e.preventDefault();
              e.stopPropagation();
              onClick(e);
            }
          : undefined
      }
    />
  );
}

type AttachedTagChipsProps = {
  tags: readonly TagOption[];
  activeTagIds?: ReadonlySet<string> | readonly string[] | undefined;
  onToggle?: ((tagId: string) => void) | undefined;
  maxVisible?: number | undefined;
  className?: string | undefined;
};

function isTagActive(
  activeTagIds: ReadonlySet<string> | readonly string[] | undefined,
  tagId: string,
): boolean {
  if (!activeTagIds) return false;
  if (activeTagIds instanceof Set) return activeTagIds.has(tagId);
  return (activeTagIds as readonly string[]).includes(tagId);
}

export function AttachedTagChips({
  tags,
  activeTagIds,
  onToggle,
  maxVisible = 4,
  className,
}: AttachedTagChipsProps) {
  const { t } = useLingui();

  if (tags.length === 0) return null;

  return (
    <span
      role="presentation"
      className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}
      onClick={(e) => e.stopPropagation()}
    >
      {tags.slice(0, maxVisible).map((tag) => {
        const tagName = tag.name;
        return (
          <AttachedTagChip
            key={tag.id}
            tag={tag}
            isActive={isTagActive(activeTagIds, tag.id)}
            title={onToggle ? t`Filter by ${tagName}` : tagName}
            onClick={
              onToggle
                ? () => {
                    onToggle(tag.id);
                  }
                : undefined
            }
          />
        );
      })}
      {tags.length > maxVisible ? (
        <TagBadgeOverflow count={tags.length - maxVisible} size="sm" />
      ) : null}
    </span>
  );
}

type InlineAttachedTagsProps = {
  tags: readonly TagOption[];
  onToggle?: ((tagId: string) => void) | undefined;
  onAssignTags?: (() => void) | undefined;
  disabled?: boolean | undefined;
};

export function InlineAttachedTags({
  tags,
  onToggle,
  onAssignTags,
  disabled = false,
}: InlineAttachedTagsProps) {
  const { t } = useLingui();

  return (
    <>
      {tags.length > 0 ? (
        <AttachedTagChips tags={tags} onToggle={onToggle} />
      ) : disabled ? null : (
        <span className="text-muted-foreground text-xs sm:text-sm">
          {t`No tags`}
        </span>
      )}
      {onAssignTags ? (
        <Button
          variant="outline"
          size="icon"
          className="size-5 shrink-0"
          onClick={onAssignTags}
          disabled={disabled}
          icon={<Plus className="size-3" />}
          aria-label={t`Assign tags`}
          tooltip={t`Assign tags`}
        />
      ) : null}
    </>
  );
}

type TagsCellProps = {
  tags: TagOption[];
  isTagFiltered: (tag: TagOption) => boolean;
  onToggleTag: (tag: TagOption, e?: MouseEvent<HTMLElement>) => void;
  emptyLabel?: ReactNode | undefined;
  readOnly?: boolean | undefined;
  onAssignTags?: (() => void) | undefined;
};

export function TagsCell({
  tags,
  isTagFiltered,
  onToggleTag,
  emptyLabel,
  readOnly = false,
  onAssignTags,
}: TagsCellProps) {
  const { t } = useLingui();

  if (tags.length === 0) {
    if (emptyLabel) return emptyLabel;

    return (
      <div
        role="presentation"
        className="group flex items-center gap-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-muted-foreground flex items-center gap-1.5 text-sm">
          <Tag className="h-3.5 w-3.5" />
          {t`No tags`}
        </span>
        {onAssignTags ? (
          <Button
            variant="outline"
            size="icon"
            className="size-5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
            onClick={(e) => {
              e.stopPropagation();
              onAssignTags();
            }}
            icon={<Plus className="size-3" />}
            aria-label={t`Assign tags`}
            tooltip={t`Assign tags`}
          />
        ) : null}
      </div>
    );
  }

  const activeTagIds = tags
    .filter((tag) => isTagFiltered(tag))
    .map((tag) => tag.id);

  return (
    <AttachedTagChips
      tags={tags}
      activeTagIds={activeTagIds}
      onToggle={
        readOnly
          ? undefined
          : (tagId) => {
              const tag = tags.find((item) => item.id === tagId);
              if (tag) onToggleTag(tag);
            }
      }
    />
  );
}
