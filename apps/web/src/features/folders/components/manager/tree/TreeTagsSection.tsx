"use client";

import { useCallback, useMemo, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  Tag,
  X,
} from "@hvelv/ui/components/icons";
import {
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@hvelv/ui/components/sidebar";
import { TagColorDot } from "@hvelv/ui/components/tagColorDot";
import { cn } from "@hvelv/ui/lib/utils";

import { SidebarEmptyState } from "@/components/common/SidebarEmptyState";
import { useOrgIdentity } from "@/features/organization";
import {
  buildRowActions,
  CreateTagButton,
  TagManageDialogsBound,
  useTagFilterNavigation,
  useTagManageActions,
  useTags,
} from "@/features/tags";

import { TreeRowMenu } from "./TreeRowMenu";

interface TreeTagsSectionProps {
  organizationSlug: string;
  sidebarCollapsed: boolean;
  canCreate?: boolean | undefined;
}

export function TreeTagsSection({
  organizationSlug,
  sidebarCollapsed,
  canCreate: canCreateProp,
}: TreeTagsSectionProps) {
  const { t } = useLingui();
  const { organizationId = "", can } = useOrgIdentity();
  const canCreate = (canCreateProp ?? true) && can("admin");
  const [isExpanded, setIsExpanded] = useState(true);
  const { tags: rawTags } = useTags({
    organizationSlug,
    organizationId,
    enabled: !sidebarCollapsed,
  });

  const tags = useMemo(
    () => rawTags.filter((tag) => !tag.id.startsWith("pending:")),
    [rawTags],
  );

  const { selectedTagIds, toggleTagFilter } = useTagFilterNavigation();

  const selectedTagIdSet = useMemo(
    () => new Set(selectedTagIds),
    [selectedTagIds],
  );

  const handleTagDeleted = useCallback(
    (tag: { id: string }) => {
      if (selectedTagIds.includes(tag.id)) {
        toggleTagFilter(tag.id);
      }
    },
    [selectedTagIds, toggleTagFilter],
  );

  const tagManage = useTagManageActions({
    organizationSlug,
    organizationId,
    onTagDeleted: handleTagDeleted,
  });

  const tagActionOptions = useMemo(
    () => buildRowActions((descriptor) => t(descriptor)),
    [t],
  );

  if (sidebarCollapsed) {
    return null;
  }

  return (
    <>
      <div className="mt-2">
        <SidebarGroupLabel
          className={cn(
            "hover:bg-sidebar-accent/50 flex items-center justify-between rounded-md px-2 py-1",
            tags.length > 0 && "cursor-pointer",
          )}
          role={tags.length > 0 ? "button" : undefined}
          tabIndex={tags.length > 0 ? 0 : undefined}
          aria-expanded={tags.length > 0 ? isExpanded : undefined}
          aria-controls={
            isExpanded && tags.length > 0 ? "tree-tags-content" : undefined
          }
          onClick={() => {
            if (tags.length > 0) {
              setIsExpanded((prev) => !prev);
            }
          }}
          onKeyDown={(e) => {
            if (tags.length === 0) return;
            if (e.key === "Enter") {
              e.preventDefault();
              setIsExpanded((prev) => !prev);
            } else if (e.key === " ") {
              // Toggle fires on keyUp (button pattern); stop page scroll now.
              e.preventDefault();
            }
          }}
          onKeyUp={(e) => {
            if (tags.length > 0 && e.key === " ") {
              e.preventDefault();
              setIsExpanded((prev) => !prev);
            }
          }}
        >
          <span className="flex items-center gap-2">
            <Tag className="h-4 w-4 shrink-0" />
            <span>
              <Trans>Tags</Trans>
            </span>
          </span>
          {tags.length === 0 ? (
            canCreate ? (
              <CreateTagButton
                organizationSlug={organizationSlug}
                compact
                iconOnly
              />
            ) : null
          ) : isExpanded ? (
            <ChevronDownIcon className="h-3 w-3" />
          ) : (
            <ChevronRightIcon className="h-3 w-3" />
          )}
        </SidebarGroupLabel>

        {tags.length === 0 ? (
          <SidebarEmptyState icon={Tag} title={<Trans>No tags</Trans>} />
        ) : null}

        {isExpanded && tags.length > 0 ? (
          <>
            <SidebarMenu id="tree-tags-content">
              {tags.map((tag) => {
                const isActive = selectedTagIdSet.has(tag.id);
                return (
                  <SidebarMenuItem key={tag.id}>
                    <SidebarMenuButton
                      isActive={isActive}
                      onClick={() => toggleTagFilter(tag.id)}
                      tooltip={tag.name}
                      className="w-full cursor-pointer gap-2"
                    >
                      <div className="flex h-full w-4 items-center justify-center">
                        <TagColorDot color={tag.color} size="indicator" />
                      </div>
                      <span className="truncate text-left">{tag.name}</span>
                    </SidebarMenuButton>
                    <div
                      data-sidebar="menu-action"
                      className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center"
                    >
                      {isActive ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="hover:bg-sidebar-accent hover:text-sidebar-accent-foreground size-6 shrink-0 border-0 shadow-none"
                          icon={<X className="size-3.5" />}
                          aria-label={t`Remove tag filter`}
                          tooltip={t`Remove tag filter`}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleTagFilter(tag.id);
                          }}
                        />
                      ) : canCreate ? (
                        <TreeRowMenu
                          actionsLabel={t`Tag actions`}
                          options={tagActionOptions}
                          onAction={(action) => {
                            if (action !== "edit" && action !== "delete") {
                              return;
                            }
                            tagManage.handleRowAction(action, tag);
                          }}
                        />
                      ) : null}
                    </div>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
            {canCreate ? (
              <div className="mt-1 ml-4 flex items-center justify-start">
                <CreateTagButton organizationSlug={organizationSlug} compact />
              </div>
            ) : null}
          </>
        ) : null}
      </div>

      <TagManageDialogsBound actions={tagManage} />
    </>
  );
}
