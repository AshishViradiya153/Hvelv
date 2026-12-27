"use server";

import { importTags as importTagsImpl } from "./importTags";
import { getContentTags as getContentTagsImpl } from "./tagContentGet";
import { updateContentTags as updateContentTagsImpl } from "./tagContentUpdate";
import { getExistingTagIds as getExistingTagIdsImpl } from "./tagExists";
import {
  createTag as createTagImpl,
  deleteTag as deleteTagImpl,
  updateTag as updateTagImpl,
} from "./tagTaxonomy";

export async function createTag(...args: Parameters<typeof createTagImpl>) {
  return createTagImpl(...args);
}
export async function deleteTag(...args: Parameters<typeof deleteTagImpl>) {
  return deleteTagImpl(...args);
}
export async function updateTag(...args: Parameters<typeof updateTagImpl>) {
  return updateTagImpl(...args);
}
export async function importTags(...args: Parameters<typeof importTagsImpl>) {
  return importTagsImpl(...args);
}
export async function getContentTags(
  ...args: Parameters<typeof getContentTagsImpl>
) {
  return getContentTagsImpl(...args);
}
export async function updateContentTags(
  ...args: Parameters<typeof updateContentTagsImpl>
) {
  return updateContentTagsImpl(...args);
}
export async function getExistingTagIds(
  ...args: Parameters<typeof getExistingTagIdsImpl>
) {
  return getExistingTagIdsImpl(...args);
}
