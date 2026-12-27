"use client";

import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

import { useSidebar } from "@hvelv/ui/components/sidebar";

import { useSidebarBehavior } from "@/hooks/layout/useSidebarBehavior";

const COLLAPSE_MS = 200;

type HoverCtx = {
  enabled: boolean;
  pin: () => void;
  unpin: () => void;
};

const HoverCtx = createContext<HoverCtx | null>(null);

export function useHoverCtx() {
  return useContext(HoverCtx);
}

export function useSidebarHover() {
  const { setOpen, isMobile } = useSidebar();
  const behavior = useSidebarBehavior();
  const enabled = behavior === "expand-on-hover" && !isMobile;
  const pinned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  const onEnter = useCallback(() => {
    if (!enabled) return;
    clearTimer();
    setOpen(true);
  }, [clearTimer, enabled, setOpen]);

  const onLeave = useCallback(() => {
    if (!enabled || pinned.current) return;

    clearTimer();
    timer.current = setTimeout(() => {
      if (!pinned.current) {
        setOpen(false);
      }
    }, COLLAPSE_MS);
  }, [clearTimer, enabled, setOpen]);

  const pin = useCallback(() => {
    if (!enabled) return;
    pinned.current = true;
    clearTimer();
    setOpen(true);
  }, [clearTimer, enabled, setOpen]);

  const unpin = useCallback(() => {
    pinned.current = false;
  }, []);

  const ctx = useMemo<HoverCtx>(
    () => ({ enabled, pin, unpin }),
    [enabled, pin, unpin],
  );

  return useMemo(
    () => ({ onEnter, onLeave, enabled, ctx }),
    [onEnter, onLeave, enabled, ctx],
  );
}

export function HoverProvider({
  value,
  children,
}: {
  value: HoverCtx;
  children: ReactNode;
}) {
  return createElement(HoverCtx.Provider, { value }, children);
}
