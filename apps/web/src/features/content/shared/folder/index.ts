import { msg } from "@lingui/core/macro";

import type { ContentScope } from "@/features/content/shared/folder/scope.ts";
import type { ContentFilter } from "@/lib/constants";

export type { ContentScope } from "@/features/content/shared/folder/scope.ts";

export { subscribeContentMoveSuccess } from "@/features/content/shared/folder/move.ts";

export const restoreBlockedTitle = msg`Restore path doesn't exist`;

export const restoreBlockedDescription = msg`You can only restore items from the root level of deleted content.`;

export function isOrgRestoreBlocked(params: {
  scope: ContentScope;
  /** Restore is only possible from the trash root, not from inside a trashed
   *  subfolder (server also validates parents). */
  folderId?: string | null | undefined;
  activeFilter?: ContentFilter | undefined;
}): boolean {
  return (
    (params.scope.kind === "org" || params.scope.kind === "personal") &&
    params.activeFilter === "deleted" &&
    !!params.folderId
  );
}
