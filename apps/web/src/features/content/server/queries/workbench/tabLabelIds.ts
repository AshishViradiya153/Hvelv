import "server-only";

import { MAX_TABS } from "@/features/organization";
import { ApiError } from "@/lib/api/errors";

export interface TabLabelIds {
  documentIds: string[];
  folderIds: string[];
  linkIds: string[];
}

function unique(ids: string[]): string[] {
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
}

/** Dedupe before the bound check; over-budget input is an error, not a silent slice that would blank tabs. */
export function tabLabelIds(input: TabLabelIds): TabLabelIds {
  const ids = {
    documentIds: unique(input.documentIds),
    folderIds: unique(input.folderIds),
    linkIds: unique(input.linkIds),
  };
  const total =
    ids.documentIds.length + ids.folderIds.length + ids.linkIds.length;
  if (total > MAX_TABS) {
    throw new ApiError({
      code: "bad_request",
      message: `Too many ids to resolve tab labels. The tab bar holds at most ${MAX_TABS} tabs.`,
    });
  }
  return ids;
}
