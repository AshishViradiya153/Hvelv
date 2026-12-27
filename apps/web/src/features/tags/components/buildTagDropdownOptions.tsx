import type { DropdownOption } from "@/components/common/forms/DropdownSelect";
import type { TagOption } from "@/features/tags/client";

import { TagOptionDot } from "./TagOptionDot";

export function buildTagDropdownOptions(
  tags: TagOption[],
  getFilterKey: (tag: TagOption) => string = (tag) => tag.id,
): DropdownOption[] {
  return tags.map((tag) => ({
    value: getFilterKey(tag),
    label: tag.name,
    icon: <TagOptionDot color={tag.color ?? null} />,
    keywords: [tag.name],
  }));
}
