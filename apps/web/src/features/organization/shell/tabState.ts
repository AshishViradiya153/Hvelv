import { tabHref, targetKey } from "@/features/organization/shell/tabTarget";
import {
  isResolved,
  MAX_PINNED,
  MAX_PREVIEWS,
  needsLabel,
  type ResolvedLabel,
  type Tab,
  type TabLabel,
  type TabsState,
} from "@/features/organization/shell/types";

export const EMPTY_TABS_STATE: TabsState = {
  pinned: [],
  previews: [],
  activeHref: null,
};

/** `unresolved` means no information, not a fake string; never sniff its contents. */
function mergeLabel(current: TabLabel, incoming: TabLabel): TabLabel {
  return isResolved(incoming) ? incoming : current;
}

export type TabsAction =
  | { type: "RESET"; pinned: Tab[] }
  | { type: "SYNC_PINS"; pinned: Tab[] }
  | { type: "OPEN"; tab: Tab; pin: boolean }
  | { type: "CLOSE"; href: string }
  | { type: "CLOSE_MANY"; hrefs: string[] }
  | { type: "TOGGLE_PIN"; href: string }
  | { type: "ACTIVATE"; href: string }
  | { type: "DEACTIVATE" }
  | { type: "REORDER_PINNED"; from: number; to: number }
  | { type: "REORDER_PREVIEWS"; from: number; to: number }
  /** Unconditional replace, used by page sync and optimistic renames. */
  | { type: "SET_LABELS"; labels: Record<string, ResolvedLabel> }
  /** Fills unresolved and stale tabs, so a response cannot overwrite a fresh label. */
  | { type: "RESOLVE_LABELS"; labels: Record<string, ResolvedLabel> };

export function orderedTabs(state: TabsState): Tab[] {
  return [...state.pinned, ...state.previews];
}

function findTab(state: TabsState, href: string): Tab | undefined {
  return (
    state.pinned.find((t) => t.href === href) ??
    state.previews.find((t) => t.href === href)
  );
}

/** All tabs belong to the current org (hydration resets on switch), so budget is plain length. */
export function canPinMore(state: TabsState): boolean {
  return state.pinned.length < MAX_PINNED;
}

/** Previews are MRU-ordered, so the active one is always last and front
 * eviction can never drop it. */
function trimPreviews(previews: Tab[]): Tab[] {
  return previews.length <= MAX_PREVIEWS
    ? previews
    : previews.slice(-MAX_PREVIEWS);
}

function activate(state: TabsState, href: string): TabsState {
  const inPins = state.pinned.some((t) => t.href === href);
  if (inPins) {
    // Pinned order is user-curated; activation must not reshuffle it.
    return state.activeHref === href ? state : { ...state, activeHref: href };
  }
  const tab = state.previews.find((t) => t.href === href);
  if (!tab)
    return state.activeHref === href ? state : { ...state, activeHref: href };
  if (state.activeHref === href) return state;
  const rest = state.previews.filter((t) => t.href !== href);
  return {
    ...state,
    previews: trimPreviews([...rest, tab]),
    activeHref: href,
  };
}

/** Names map by target identity, so renames land on the right tab; blank names ignored. */
function applyLabels(
  state: TabsState,
  labels: Record<string, ResolvedLabel>,
  onlyUnresolved: boolean,
): TabsState {
  const byKey = new Map<string, ResolvedLabel>();
  for (const [key, value] of Object.entries(labels)) {
    const name = value.name.trim();
    if (!name) continue;
    byKey.set(key, value.icon ? { name, icon: value.icon } : { name });
  }
  if (byKey.size === 0) return state;

  const relabel = (tab: Tab): Tab => {
    if (onlyUnresolved && !needsLabel(tab.label)) return tab;
    const next = byKey.get(targetKey(tab.target));
    if (!next) return tab;
    const icon = next.icon ?? existingIcon(tab.label);
    const name = next.name;
    if (
      tab.label.status === "resolved" &&
      !tab.label.stale &&
      tab.label.name === name &&
      tab.label.icon === icon
    ) {
      return tab;
    }
    return {
      ...tab,
      label: icon
        ? { status: "resolved", name, icon }
        : { status: "resolved", name },
    };
  };

  let changed = false;
  const hasChanged = (): boolean => changed;
  const mapList = (list: Tab[]): Tab[] => {
    let touched = false;
    const next: Tab[] = [];
    for (const tab of list) {
      const updated = relabel(tab);
      if (updated !== tab) touched = true;
      next.push(updated);
    }
    if (touched) changed = true;
    return touched ? next : list;
  };

  const pinned = mapList(state.pinned);
  const previews = mapList(state.previews);
  return hasChanged() ? { ...state, pinned, previews } : state;
}

function existingIcon(label: TabLabel): string | undefined {
  return label.status === "resolved" ? label.icon : undefined;
}

export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case "RESET": {
      return {
        pinned: action.pinned.slice(0, MAX_PINNED),
        previews: [],
        activeHref: null,
      };
    }

    case "SYNC_PINS": {
      const pinned = action.pinned.slice(0, MAX_PINNED);
      const pinnedHrefs = new Set(pinned.map((t) => t.href));
      const previews = state.previews.filter((t) => !pinnedHrefs.has(t.href));
      const activeHref =
        state.activeHref &&
        (pinnedHrefs.has(state.activeHref) ||
          previews.some((t) => t.href === state.activeHref))
          ? state.activeHref
          : null;
      return { pinned, previews, activeHref };
    }

    case "OPEN": {
      const incoming: Tab = {
        ...action.tab,
        href: tabHref(action.tab.organizationSlug, action.tab.target),
      };
      const existing = findTab(state, incoming.href);
      if (existing) {
        const merged: Tab = {
          ...existing,
          label: mergeLabel(existing.label, incoming.label),
        };
        const isPinned = state.pinned.some((t) => t.href === merged.href);
        // Opening an already-open tab with pin=true promotes it, which is what
        // a double-click on an open row means.
        if (action.pin && !isPinned && canPinMore(state)) {
          return activate(
            {
              ...state,
              pinned: [...state.pinned, merged],
              previews: state.previews.filter((t) => t.href !== merged.href),
            },
            merged.href,
          );
        }
        const next: TabsState = {
          ...state,
          pinned: state.pinned.map((t) =>
            t.href === merged.href ? merged : t,
          ),
          previews: state.previews.map((t) =>
            t.href === merged.href ? merged : t,
          ),
        };
        return activate(next, merged.href);
      }

      if (action.pin && canPinMore(state)) {
        return activate(
          { ...state, pinned: [...state.pinned, incoming] },
          incoming.href,
        );
      }
      return activate(
        { ...state, previews: trimPreviews([...state.previews, incoming]) },
        incoming.href,
      );
    }

    case "CLOSE": {
      return closeMany(state, [action.href]);
    }

    case "CLOSE_MANY": {
      return closeMany(state, action.hrefs);
    }

    case "TOGGLE_PIN": {
      const tab = findTab(state, action.href);
      if (!tab) return state;
      if (state.pinned.some((t) => t.href === action.href)) {
        // Unpinning keeps the tab open as the newest preview.
        return activate(
          {
            ...state,
            pinned: state.pinned.filter((t) => t.href !== action.href),
            previews: trimPreviews([...state.previews, tab]),
          },
          action.href,
        );
      }
      if (!canPinMore(state)) return state;
      return activate(
        {
          ...state,
          pinned: [...state.pinned, tab],
          previews: state.previews.filter((t) => t.href !== action.href),
        },
        action.href,
      );
    }

    case "ACTIVATE":
      return activate(state, action.href);

    case "DEACTIVATE":
      return state.activeHref === null ? state : { ...state, activeHref: null };

    case "REORDER_PINNED": {
      const next = reorder(state.pinned, action.from, action.to);
      return next === state.pinned ? state : { ...state, pinned: next };
    }

    case "REORDER_PREVIEWS": {
      const next = reorder(state.previews, action.from, action.to);
      return next === state.previews ? state : { ...state, previews: next };
    }

    case "SET_LABELS":
      return applyLabels(state, action.labels, false);

    case "RESOLVE_LABELS":
      return applyLabels(state, action.labels, true);

    default:
      return state;
  }
}

function reorder<T>(list: T[], from: number, to: number): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= list.length ||
    to >= list.length
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return list;
  next.splice(to, 0, moved);
  return next;
}

function closeMany(state: TabsState, hrefs: string[]): TabsState {
  const closing = new Set(hrefs);
  if (closing.size === 0) return state;

  const before = orderedTabs(state);
  const firstClosedIndex = before.findIndex((t) => closing.has(t.href));
  if (firstClosedIndex === -1) return state;

  const pinned = state.pinned.filter((t) => !closing.has(t.href));
  const previews = trimPreviews(
    state.previews.filter((t) => !closing.has(t.href)),
  );

  let activeHref = state.activeHref;
  if (activeHref && closing.has(activeHref)) {
    const after = orderedTabs({ pinned, previews, activeHref: null });
    // Prefer the right neighbour, matching editor tab-close behaviour.
    activeHref =
      after[firstClosedIndex]?.href ??
      after[firstClosedIndex - 1]?.href ??
      null;
  }

  return { pinned, previews, activeHref };
}
