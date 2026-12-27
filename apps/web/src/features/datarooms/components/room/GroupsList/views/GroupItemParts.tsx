"use client";

import { Plural } from "@lingui/react/macro";

import { CardMetaDate } from "@/components/common/CardMetaDate";
import type { TagOption } from "@/features/tags";

import type { GroupRow } from "../useGroupsList";

/** Tags attached to a group, resolved against the org tag map. */
export function groupTagsOf(
  group: GroupRow,
  tagById: Map<string, TagOption>,
): TagOption[] {
  return (group.tagIds ?? []).flatMap((id) => {
    const tag = tagById.get(id);
    return tag ? [tag] : [];
  });
}

/** Members · links · updated line shared by the grid and list views. */
export function GroupMetaLine({
  group,
  className,
}: {
  group: GroupRow;
  className?: string | undefined;
}) {
  const memberCount = group._count.memberships;
  const linkCount = group._count.links;
  return (
    <span
      className={
        className ?? "text-muted-foreground mt-1 block truncate text-xs"
      }
    >
      <Plural value={memberCount} one="# member" other="# members" />
      <span aria-hidden> · </span>
      <Plural value={linkCount} one="# link" other="# links" />
      <span aria-hidden> · </span>
      <CardMetaDate
        date={group.updatedAt}
        formatOptions={{
          month: "short",
          day: "numeric",
          year: "numeric",
        }}
      />
    </span>
  );
}
