export function normalizePerms(
  canView: boolean,
  canDownload: boolean,
): { canView: boolean; canDownload: boolean } {
  return {
    canView,
    canDownload: canView ? canDownload : false,
  };
}

/** Maps toggle values ("view" / "download") to stored flags. Keep aligned with
 * `LinkPermissionsSidebar` `updatePermissions` (per-item, non-cascade). */
export function togglesToPerms(
  toggles: string[],
  priorDownload: boolean,
): { canView: boolean; canDownload: boolean } {
  let canView = toggles.includes("view");
  let canDownload = toggles.includes("download");

  if (!canView && priorDownload) {
    canDownload = false;
  } else if (canDownload && !canView) {
    canView = true;
  }

  return normalizePerms(canView, canDownload);
}
