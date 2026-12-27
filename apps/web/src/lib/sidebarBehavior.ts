import { safeDestr } from "destr";
import { z } from "zod";

export const SIDEBAR_BEHAVIOR_KEY = "sidebar-behavior";
export const SIDEBAR_BEHAVIOR_EVENT = "sidebar-behavior-changed";

const sidebarBehaviorSchema = z.enum([
  "expanded",
  "collapsed",
  "expand-on-hover",
]);

export type SidebarBehavior = z.infer<typeof sidebarBehaviorSchema>;

export function readSidebarBehaviorStore(): SidebarBehavior | null {
  if (typeof window === "undefined") return null;

  try {
    const item = window.localStorage.getItem(SIDEBAR_BEHAVIOR_KEY);
    if (!item) return null;
    const parsed = sidebarBehaviorSchema.safeParse(safeDestr(item));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeSidebarBehaviorStore(behavior: SidebarBehavior): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SIDEBAR_BEHAVIOR_KEY, behavior);
  } catch {
    /* storage unavailable */
  }
}

export function sidebarBehaviorFromStore(): SidebarBehavior {
  return readSidebarBehaviorStore() ?? "expanded";
}

export function isSidebarExpandedDefault(behavior: SidebarBehavior): boolean {
  return behavior === "expanded";
}

export function dispatchSidebarBehavior() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SIDEBAR_BEHAVIOR_EVENT));
}
