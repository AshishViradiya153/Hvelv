import type { TagRecord } from "@/features/tags/server/tagCrud";

export function toTag(tag: TagRecord) {
  return {
    id: tag.id,
    name: tag.name,
    color: tag.color,
    organizationId: tag.organizationId,
    createdAt: tag.createdAt.toISOString(),
  };
}
