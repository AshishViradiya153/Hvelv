"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
} from "react";

import { keyboardKey } from "@hvelv/shared/lib/keyboard";

import { stableSort } from "../lib/utils";

type KeyboardShortcutListener = {
  id: string;
  key: string | string[];
  enabled?: boolean | undefined;
  priority?: number | undefined;
  modal?: boolean | undefined;
  sheet?: boolean | undefined;
};

type RegisteredListener = KeyboardShortcutListener & {
  callback: (e: KeyboardEvent) => void;
};

const OPEN_DIALOG_LAYER_SELECTOR =
  '[data-state="open"][role="dialog"], [data-state="open"][role="alertdialog"]';
const OPEN_SHEET_LAYER_SELECTOR =
  '[data-sheet-overlay], [data-slot="sheet-content"][data-state="open"]';

export function hasOpenModalLayer(
  doc: Document | null = typeof document === "undefined" ? null : document,
): boolean {
  if (!doc) return false;
  return (
    doc.querySelector(
      `${OPEN_DIALOG_LAYER_SELECTOR}, ${OPEN_SHEET_LAYER_SELECTOR}`,
    ) !== null
  );
}

function hasOpenSheetLayer(
  doc: Document | null = typeof document === "undefined" ? null : document,
): boolean {
  if (!doc) return false;
  return doc.querySelector(OPEN_SHEET_LAYER_SELECTOR) !== null;
}

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="spinbutton"], [role="combobox"]';

const NATIVE_ACTIVATION_SELECTOR =
  'button, a[href], [role="button"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]';

const ARROW_CONSUMING_SELECTOR =
  'select, [role="slider"], [role="spinbutton"], [role="listbox"], [role="menu"], [role="combobox"], [role="tablist"], [role="textbox"]';

const ARROW_KEYS = new Set([
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "home",
  "end",
  "pageup",
  "pagedown",
]);

function isEditableTarget(target: HTMLElement | null): boolean {
  if (!target) return false;
  if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return true;
  if (target.isContentEditable) return true;
  return target.closest(EDITABLE_SELECTOR) !== null;
}

function isActivationKey(key: string): boolean {
  return key === " " || key === "spacebar" || key === "enter";
}

const KeyboardShortcutContext = createContext<{
  register: (listener: RegisteredListener) => void;
  unregister: (id: string) => void;
}>({
  register: () => {},
  unregister: () => {},
});

export function KeyboardShortcutProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const listenersRef = useRef(new Map<string, RegisteredListener>());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const listeners = Array.from(listenersRef.current.values());

      if (e.isComposing) return;
      if (e.defaultPrevented) return;

      const key = keyboardKey(e);
      if (!key) return;

      const target = e.target as HTMLElement | null;

      if (
        e.key === "Meta" ||
        e.key === "Control" ||
        e.key === "Alt" ||
        e.key === "Shift"
      ) {
        return;
      }

      const pressedKey = [
        ...(e.metaKey ? ["meta"] : []),
        ...(e.ctrlKey ? ["ctrl"] : []),
        ...(e.altKey ? ["alt"] : []),
        ...(e.shiftKey ? ["shift"] : []),
        key,
      ].join("+");

      const hasModifier = e.metaKey || e.ctrlKey || e.altKey;

      if (isEditableTarget(target)) {
        return;
      }

      if (!hasModifier) {
        if (
          isActivationKey(key) &&
          target?.closest(NATIVE_ACTIVATION_SELECTOR)
        ) {
          return;
        }
        // Backspace on a focused control must not trigger row deletion
        // (browser back-navigation / widget editing semantics win).
        if (
          key === "backspace" &&
          target?.closest(NATIVE_ACTIVATION_SELECTOR)
        ) {
          return;
        }
        if (ARROW_KEYS.has(key) && target?.closest(ARROW_CONSUMING_SELECTOR)) {
          return;
        }
      }

      const modalLayerOpen = hasOpenModalLayer();
      const sheetLayerOpen = hasOpenSheetLayer();
      // An open menu (dropdown/context) owns the keyboard: row shortcuts
      // must not fire underneath it.
      const menuLayerOpen =
        document.querySelector('[role="menu"][data-state="open"]') !== null;

      const matchingListeners = listeners.filter((l) => {
        if (l.enabled === false) return false;
        if (menuLayerOpen && !modalLayerOpen) return false;
        if (modalLayerOpen !== !!l.modal) return false;
        if (sheetLayerOpen !== !!l.sheet) return false;
        return Array.isArray(l.key)
          ? l.key.includes(pressedKey)
          : l.key === pressedKey;
      });

      if (!matchingListeners.length) return;

      const topListener = stableSort(
        matchingListeners,
        (a, b) => (b.priority ?? 0) - (a.priority ?? 0),
      )[0];

      if (!topListener) return;

      e.preventDefault();
      topListener.callback(e);
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const register = useCallback((listener: RegisteredListener) => {
    listenersRef.current.set(listener.id, listener);
  }, []);

  const unregister = useCallback((id: string) => {
    listenersRef.current.delete(id);
  }, []);

  const contextValue = useMemo(
    () => ({ register, unregister }),
    [register, unregister],
  );

  return (
    <KeyboardShortcutContext.Provider value={contextValue}>
      {children}
    </KeyboardShortcutContext.Provider>
  );
}

export function useKeyboardShortcut(
  key: KeyboardShortcutListener["key"],
  callback: (e: KeyboardEvent) => void,
  options: Pick<
    KeyboardShortcutListener,
    "enabled" | "priority" | "modal" | "sheet"
  > = {},
) {
  const id = useId();
  const { register, unregister } = useContext(KeyboardShortcutContext);

  const latest = useRef({ callback, key });
  useEffect(() => {
    latest.current = { callback, key };
  }, [callback, key]);
  const shortcutKey = Array.isArray(key) ? key.join("+") : key;

  const { enabled = true, priority, modal, sheet } = options;

  useEffect(() => {
    if (!enabled) {
      unregister(id);
      return;
    }

    register({
      id,
      key: latest.current.key,
      priority,
      modal,
      sheet,
      callback: (e) => latest.current.callback(e),
    });

    return () => unregister(id);
  }, [id, shortcutKey, enabled, priority, modal, sheet, register, unregister]);
}
