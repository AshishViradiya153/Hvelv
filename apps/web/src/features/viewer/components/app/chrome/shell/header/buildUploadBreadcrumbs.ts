import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

export type ViewerCrumb = {
  id: string | null;
  name: string | MessageDescriptor;
};

export function buildUploadBreadcrumbs(
  currentFolderId: string,
  folders: ReadonlyArray<{ id: string; name: string; parentId: string | null }>,
  currentFolder?: { id: string; name: string } | null,
): ViewerCrumb[] {
  const path: ViewerCrumb[] = [{ id: null, name: msg`Home` }];
  if (!currentFolderId || currentFolderId === "root") return path;

  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: ViewerCrumb[] = [];
  let cur: string | null = currentFolderId;
  let guard = 0;
  while (cur && guard++ < 20) {
    const n = byId.get(cur);
    if (!n) {
      if (currentFolder) {
        chain.unshift({ id: currentFolder.id, name: currentFolder.name });
      }
      break;
    }
    chain.unshift({ id: n.id, name: n.name });
    cur = n.parentId;
  }
  path.push(...chain);
  return path;
}
