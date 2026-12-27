import { keyboardKey } from "@hvelv/shared/lib/keyboard";

import { detectScreenshotShortcut } from "./screenshotKeyboard";

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT"
    ? true
    : target.isContentEditable;
}

function disableContextMenu(): () => void {
  const handleContextMenu = (e: MouseEvent) => {
    if (isEditable(e.target)) return;

    e.preventDefault();
    e.stopPropagation();
  };

  document.addEventListener("contextmenu", handleContextMenu, {
    capture: true,
  });

  return () => {
    document.removeEventListener("contextmenu", handleContextMenu, {
      capture: true,
    });
  };
}

function disableTextSelection(): () => void {
  const handleSelectStart = (e: Event) => {
    if (isEditable(e.target)) return;
    e.preventDefault();
  };

  const handleDragStart = (e: DragEvent) => {
    if (isEditable(e.target)) return;
    e.preventDefault();
  };

  document.addEventListener("selectstart", handleSelectStart, {
    capture: true,
  });
  document.addEventListener("dragstart", handleDragStart, { capture: true });

  const style = document.createElement("style");
  style.textContent = `
    * {
      -webkit-user-select: none !important;
      -moz-user-select: none !important;
      -ms-user-select: none !important;
      user-select: none !important;
      -webkit-touch-callout: none !important;
      -webkit-tap-highlight-color: transparent !important;
    }
    input, textarea, select, [contenteditable] {
      -webkit-user-select: text !important;
      -moz-user-select: text !important;
      -ms-user-select: text !important;
      user-select: text !important;
      -webkit-touch-callout: default !important;
    }
  `;
  document.head.appendChild(style);

  return () => {
    document.removeEventListener("selectstart", handleSelectStart, {
      capture: true,
    });
    document.removeEventListener("dragstart", handleDragStart, {
      capture: true,
    });
    // Remove this instance's node by reference. A shared id would let a
    // second guard's cleanup delete this one (or vice versa).
    style.remove();
  };
}

function disableKeyboardShortcuts(): () => void {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (detectScreenshotShortcut(e)) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return;
    }

    if (!(e.ctrlKey || e.metaKey) || isEditable(e.target)) return;

    const blocked = ["u", "s", "p", "a", "c", "v"];
    if (blocked.includes(keyboardKey(e))) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  document.addEventListener("keydown", handleKeyDown, { capture: true });

  return () => {
    document.removeEventListener("keydown", handleKeyDown, { capture: true });
  };
}

function disableClipboard(): () => void {
  const block = (e: ClipboardEvent) => {
    if (isEditable(e.target)) return;

    e.preventDefault();
    e.stopPropagation();
  };

  document.addEventListener("copy", block, { capture: true });
  document.addEventListener("cut", block, { capture: true });
  document.addEventListener("paste", block, { capture: true });

  return () => {
    document.removeEventListener("copy", block, { capture: true });
    document.removeEventListener("cut", block, { capture: true });
    document.removeEventListener("paste", block, { capture: true });
  };
}

function disablePrinting(): () => void {
  const style = document.createElement("style");
  style.textContent = `
      @media print {
        body > * {
          display: none !important;
        }
        body::before {
          content: "Printing is not allowed for this document." !important;
          display: block !important;
          position: fixed !important;
          top: 50% !important;
          left: 50% !important;
          transform: translate(-50%, -50%) !important;
          font-size: 18px !important;
          color: #000 !important;
        }
      }
    `;
  document.head.appendChild(style);

  return () => style.remove();
}

function createWindowFocusTracker(
  onFocus: () => void,
  onBlur: () => void,
): () => void {
  const handleVisibilityChange = () => {
    if (document.hidden) {
      onBlur();
    } else {
      onFocus();
    }
  };

  window.addEventListener("focus", onFocus);
  window.addEventListener("blur", onBlur);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return () => {
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("blur", onBlur);
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };
}

function detectDevTools(
  onDevToolsOpen: () => void,
  onDevToolsClose: () => void,
): () => void {
  let devToolsOpen = false;
  const threshold = 160; // Chrome height/width when devtools dock

  // Measured at mount: an absolute outer-minus-inner delta also trips on
  // browser zoom, which would blur the viewer permanently.
  const baseHeight = window.outerHeight - window.innerHeight;
  const baseWidth = window.outerWidth - window.innerWidth;

  const checkDevTools = () => {
    const heightDiff = window.outerHeight - window.innerHeight - baseHeight;
    const widthDiff = window.outerWidth - window.innerWidth - baseWidth;

    const isOpen = heightDiff > threshold || widthDiff > threshold;

    if (isOpen && !devToolsOpen) {
      devToolsOpen = true;
      onDevToolsOpen();
    } else if (!isOpen && devToolsOpen) {
      devToolsOpen = false;
      onDevToolsClose();
    }
  };

  const interval = setInterval(checkDevTools, 500);

  return () => {
    clearInterval(interval);
  };
}

const noop = () => {};
export function enableScreenshotProtection(
  options: {
    onWindowBlur?: (() => void) | undefined;
    onWindowFocus?: (() => void) | undefined;
    onDevToolsOpen?: (() => void) | undefined;
    onDevToolsClose?: (() => void) | undefined;
  } = {},
): () => void {
  const cleanups = [
    disableContextMenu(),
    disableTextSelection(),
    disableKeyboardShortcuts(),
    disableClipboard(),
    disablePrinting(),
  ];

  const { onWindowBlur, onWindowFocus, onDevToolsOpen, onDevToolsClose } =
    options;

  if (onWindowBlur || onWindowFocus) {
    cleanups.push(
      createWindowFocusTracker(onWindowFocus ?? noop, onWindowBlur ?? noop),
    );
  }

  if (onDevToolsOpen || onDevToolsClose) {
    cleanups.push(
      detectDevTools(onDevToolsOpen ?? noop, onDevToolsClose ?? noop),
    );
  }

  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
