// Capture triggers are technical identifiers: consumers only check
// truthiness, so the key names are never displayed or translated.
import { keyboardKey } from "@hvelv/shared/lib/keyboard";

const CMD_SHIFT_3 = "Cmd + Shift + 3" as const;
const CMD_SHIFT_4 = "Cmd + Shift + 4" as const;
const CMD_SHIFT_5 = "Cmd + Shift + 5" as const;
const CMD_SHIFT_4_SPACE = "Cmd + Shift + 4 + Space" as const;
const PRINT_SCREEN = "PrintScreen" as const;
const CTRL_PRINT_SCREEN = "Ctrl + PrintScreen" as const;
const ALT_PRINT_SCREEN = "Alt + PrintScreen" as const;
const WIN_PRINT_SCREEN = "Win + PrintScreen" as const;
const SHIFT_PRINT_SCREEN = "Shift + PrintScreen" as const;
const CTRL_ALT_PRINT_SCREEN = "Ctrl + Alt + PrintScreen" as const;
const F13_KEY = "F13" as const;
const WIN_SHIFT_S_SNIPPING_TOOL = "Win + Shift + S (Snipping Tool)" as const;
const WIN_G_GAME_BAR = "Win + G (Game Bar)" as const;
const F12_DEVELOPER_TOOLS = "F12 (Developer Tools)" as const;
const CTRL_CMD_SHIFT_I = "Ctrl/Cmd + Shift + I" as const;
const CMD_OPTION_I = "Cmd + Option + I" as const;
const CTRL_CMD_SHIFT_C = "Ctrl/Cmd + Shift + C" as const;
const CMD_OPTION_C = "Cmd + Option + C" as const;
const CTRL_CMD_SHIFT_J = "Ctrl/Cmd + Shift + J" as const;

type CaptureTrigger =
  | typeof CMD_SHIFT_3
  | typeof CMD_SHIFT_4
  | typeof CMD_SHIFT_5
  | typeof CMD_SHIFT_4_SPACE
  | typeof PRINT_SCREEN
  | typeof CTRL_PRINT_SCREEN
  | typeof ALT_PRINT_SCREEN
  | typeof WIN_PRINT_SCREEN
  | typeof SHIFT_PRINT_SCREEN
  | typeof CTRL_ALT_PRINT_SCREEN
  | typeof F13_KEY
  | typeof WIN_SHIFT_S_SNIPPING_TOOL
  | typeof WIN_G_GAME_BAR
  | typeof F12_DEVELOPER_TOOLS
  | typeof CTRL_CMD_SHIFT_I
  | typeof CMD_OPTION_I
  | typeof CTRL_CMD_SHIFT_C
  | typeof CMD_OPTION_C
  | typeof CTRL_CMD_SHIFT_J;

function isPrintScreen(e: KeyboardEvent): boolean {
  return (
    e.key === "PrintScreen" || e.code === "PrintScreen" || e.code === "F13"
  );
}

function isDigit(e: KeyboardEvent, digit: 3 | 4 | 5): boolean {
  return e.key === String(digit) || e.code === `Digit${digit}`;
}

export function detectScreenshotShortcut(
  e: KeyboardEvent,
): CaptureTrigger | null {
  if (isPrintScreen(e)) {
    if (e.ctrlKey && e.altKey) return CTRL_ALT_PRINT_SCREEN;
    if (e.altKey) return ALT_PRINT_SCREEN;
    if (e.metaKey) return WIN_PRINT_SCREEN;
    if (e.ctrlKey) return CTRL_PRINT_SCREEN;
    if (e.shiftKey) return SHIFT_PRINT_SCREEN;
    return e.code === "F13" ? F13_KEY : PRINT_SCREEN;
  }

  if (e.metaKey && e.shiftKey) {
    if (isDigit(e, 3)) return CMD_SHIFT_3;
    if (isDigit(e, 4)) return CMD_SHIFT_4;
    if (isDigit(e, 5)) return CMD_SHIFT_5;
    if (e.code === "Space" || e.key === " ") return CMD_SHIFT_4_SPACE;
    if (e.key === "s" || e.key === "S") return WIN_SHIFT_S_SNIPPING_TOOL;
  }

  if (e.metaKey && (e.key === "g" || e.key === "G")) {
    return WIN_G_GAME_BAR;
  }

  if (e.key === "F12" || e.code === "F12") return F12_DEVELOPER_TOOLS;

  const cmdOrCtrl = e.ctrlKey || e.metaKey;

  if (cmdOrCtrl && e.shiftKey) {
    const key = keyboardKey(e);
    if (key === "i") return CTRL_CMD_SHIFT_I;
    if (key === "c") return CTRL_CMD_SHIFT_C;
    if (key === "j") return CTRL_CMD_SHIFT_J;
  }

  if (e.metaKey && e.altKey) {
    const key = keyboardKey(e);
    if (key === "i") return CMD_OPTION_I;
    if (key === "c") return CMD_OPTION_C;
  }

  return null;
}
