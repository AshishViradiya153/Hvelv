import type { ReactNode } from "react";

import { PowerIcon } from "./powerIcon";

export type FeatureLock = {
  locked: boolean;
  ready: boolean;
  guard: (onAllow: () => void) => void;
};

type ToggleProps = {
  disabled: boolean;
  thumbIcon: ReactNode;
  onCheckedChange:
    ((next: boolean, set: (value: boolean) => void) => void) | undefined;
};

export function lockIcon(
  locked: boolean,
  fallback: ReactNode,
  className = "h-4 w-4",
): ReactNode {
  return locked ? <PowerIcon className={className} /> : fallback;
}

function PowerThumb() {
  return <PowerIcon className="text-primary! size-2.5!" />;
}

const unlockedToggle: ToggleProps = {
  disabled: false,
  thumbIcon: undefined,
  onCheckedChange: undefined,
};

const toggleCache = new WeakMap<FeatureLock, ToggleProps>();

export function featureToggle(lock?: FeatureLock): ToggleProps {
  if (lock == null) return unlockedToggle;
  const cached = toggleCache.get(lock);
  if (cached) return cached;
  const next: ToggleProps = {
    disabled: !lock.ready,
    thumbIcon: lock.locked ? <PowerThumb /> : undefined,
    onCheckedChange: (next, set) => {
      if (lock.locked && next) {
        lock.guard(() => set(true));
        return;
      }
      set(next);
    },
  };
  toggleCache.set(lock, next);
  return next;
}
