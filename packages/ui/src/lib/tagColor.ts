import type { CSSProperties } from "react";

import { cn } from "./utils";

type Rgb = { r: number; g: number; b: number };

function parseTagHexColor(color: string): Rgb | null {
  const raw = color.trim().replace(/^#/, "");
  if (raw.length === 3) {
    if (!/^[0-9a-fA-F]{3}$/.test(raw)) return null;
    const [r, g, b] = raw.split("");
    if (!r || !g || !b) return null;
    return {
      r: Number.parseInt(r + r, 16),
      g: Number.parseInt(g + g, 16),
      b: Number.parseInt(b + b, 16),
    };
  }
  if (raw.length === 6 && /^[0-9a-fA-F]{6}$/.test(raw)) {
    return {
      r: Number.parseInt(raw.slice(0, 2), 16),
      g: Number.parseInt(raw.slice(2, 4), 16),
      b: Number.parseInt(raw.slice(4, 6), 16),
    };
  }
  return null;
}

function normalizeTagHexColor(color: string): string {
  const trimmed = color.trim();
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

export type TagBadgeAppearance = {
  className: string;
  style?: CSSProperties | undefined;
};

export function getTagBadgeAppearance(
  color: string | null | undefined,
  options?: { active?: boolean | undefined },
): TagBadgeAppearance {
  const active = options?.active ?? false;

  if (!color?.trim()) {
    return {
      className: active
        ? "bg-foreground/10 text-foreground shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
        : "bg-foreground/[0.06] text-muted-foreground",
      style: undefined,
    };
  }

  const rgb = parseTagHexColor(color);
  if (!rgb) {
    return {
      className: active
        ? "bg-foreground/10 text-foreground shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
        : "bg-foreground/[0.06] text-muted-foreground",
      style: undefined,
    };
  }

  const fillAlpha = active ? 0.34 : 0.18;
  const ringAlpha = active ? 0.55 : 0;

  return {
    className: cn(
      "border-transparent text-muted-foreground",
      active && "text-foreground",
    ),
    style: {
      backgroundColor: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${fillAlpha})`,
      boxShadow: ringAlpha
        ? `inset 0 0 0 1px rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${ringAlpha})`
        : undefined,
    },
  };
}

export const TAG_NEUTRAL_DOT_CLASS = "bg-black dark:bg-white";

export function getTagDotColor(
  color: string | null | undefined,
): string | null {
  if (!color?.trim() || !parseTagHexColor(color)) return null;
  return normalizeTagHexColor(color);
}
