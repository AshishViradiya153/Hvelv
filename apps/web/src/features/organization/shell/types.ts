import type { ContentFilter } from "@/lib/constants";

import type { ResolvedLabel } from "../shared/workbench/types";

export type { ResolvedLabel };
export { MAX_PINNED, MAX_PREVIEWS } from "../shared/workbench/tabLimits";

export type TabTarget =
  | { kind: "document"; documentId: string; dataroomId?: string | undefined }
  | { kind: "org-folder"; folderId: string; contentFilter: ContentFilter }
  | { kind: "personal-folder"; folderId: string }
  | { kind: "dataroom-folder"; folderId: string; dataroomId: string }
  | { kind: "link"; linkId: string };

export type TabKind = TabTarget["kind"];

export type TabLabel =
  | ({ status: "resolved" } & ResolvedLabel & { stale?: true | undefined })
  | { status: "unresolved" };

export interface Tab {
  href: string;
  organizationSlug: string;
  target: TabTarget;
  label: TabLabel;
}

export interface TabsState {
  pinned: Tab[];
  previews: Tab[];
  activeHref: string | null;
}

export interface OpenTabRequest {
  organizationSlug: string;
  target: TabTarget;
  label?: TabLabel | undefined;
  pin?: boolean | undefined;
}

export const PINS_STORAGE_VERSION = 2;
export const PINS_STORAGE_KEY = "Hvelv:workbench-pins";
export const TAB_BAR_VISIBLE_KEY = "Hvelv:workbench-tab-bar-visible";

export const UNRESOLVED_LABEL: TabLabel = { status: "unresolved" };

export function isResolved(
  label: TabLabel,
): label is Extract<TabLabel, { status: "resolved" }> {
  return label.status === "resolved" && label.name.trim().length > 0;
}

export function needsLabel(label: TabLabel): boolean {
  return label.status !== "resolved" || label.stale === true;
}

export function toTabLabel(
  name: string | null | undefined,
  icon?: string,
): TabLabel {
  const trimmed = name?.trim();
  if (!trimmed) return UNRESOLVED_LABEL;
  return icon
    ? { status: "resolved", name: trimmed, icon }
    : { status: "resolved", name: trimmed };
}
