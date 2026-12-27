import { findMissingTags } from "./findMissingTags";

export async function tagBelongsToOrg(
  organizationId: string,
  tagId: string,
): Promise<boolean> {
  return (await findMissingTags(organizationId, [tagId])).length === 0;
}
