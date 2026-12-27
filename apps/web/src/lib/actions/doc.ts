"use server";

import { createDocument as createDocumentImpl } from "./docCreate";
import {
  renameDocument as renameDocumentImpl,
  rerunDocumentProcessing as rerunDocumentProcessingImpl,
  updateDocSettings as updateDocSettingsImpl,
} from "./docManage";
import {
  addDocVersion as addDocVersionImpl,
  renameVersion as renameVersionImpl,
  restoreVersion as restoreVersionImpl,
} from "./docVersions";

export async function createDocument(
  ...args: Parameters<typeof createDocumentImpl>
) {
  return createDocumentImpl(...args);
}
export async function addDocVersion(
  ...args: Parameters<typeof addDocVersionImpl>
) {
  return addDocVersionImpl(...args);
}
export async function renameVersion(
  ...args: Parameters<typeof renameVersionImpl>
) {
  return renameVersionImpl(...args);
}
export async function restoreVersion(
  ...args: Parameters<typeof restoreVersionImpl>
) {
  return restoreVersionImpl(...args);
}
export async function renameDocument(
  ...args: Parameters<typeof renameDocumentImpl>
) {
  return renameDocumentImpl(...args);
}
export async function rerunDocumentProcessing(
  ...args: Parameters<typeof rerunDocumentProcessingImpl>
) {
  return rerunDocumentProcessingImpl(...args);
}
export async function updateDocSettings(
  ...args: Parameters<typeof updateDocSettingsImpl>
) {
  return updateDocSettingsImpl(...args);
}
