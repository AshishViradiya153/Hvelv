import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

export type EmojiCategoryId =
  | "smileys"
  | "people"
  | "nature"
  | "food"
  | "travel"
  | "activities"
  | "objects"
  | "symbols"
  | "flags";

export type Emoji = {
  emoji: string;
  keywords: string[];
  category: EmojiCategoryId;
};

type CatalogRow = {
  e: string;
  k: string[];
  c: EmojiCategoryId;
};

const EMOJI_CATEGORIES: { id: EmojiCategoryId; label: MessageDescriptor }[] = [
  { id: "smileys", label: msg`Smileys & Emotion` },
  { id: "people", label: msg`People & Body` },
  { id: "nature", label: msg`Animals & Nature` },
  { id: "food", label: msg`Food & Drink` },
  { id: "travel", label: msg`Travel & Places` },
  { id: "activities", label: msg`Activities` },
  { id: "objects", label: msg`Objects` },
  { id: "symbols", label: msg`Symbols` },
  { id: "flags", label: msg`Flags` },
];

const EMOJI_CATEGORY_IDS: ReadonlySet<string> = new Set(
  EMOJI_CATEGORIES.map((category) => category.id),
);

/** Validates a JSON catalog row before it is trusted as a `CatalogRow`. */
function isCatalogRow(value: unknown): value is CatalogRow {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row["e"] === "string" &&
    Array.isArray(row["k"]) &&
    row["k"].every((keyword: unknown) => typeof keyword === "string") &&
    typeof row["c"] === "string" &&
    EMOJI_CATEGORY_IDS.has(row["c"])
  );
}

/** Full Unicode emoji set (GitHub gemoji catalog), loaded on demand. */
let orgEmojis: Emoji[] | null = null;
let orgEmojisPromise: Promise<Emoji[]> | null = null;

export function isOrgEmojiCatalogLoaded(): boolean {
  return orgEmojis !== null;
}

/** The catalog is 150 KB+: load it when the picker opens, not with the page. */
export function loadOrgEmojis(): Promise<Emoji[]> {
  orgEmojisPromise ??= import("./emojiCatalog.json")
    .then(({ default: catalog }) => {
      orgEmojis = catalog.map((row, index) => {
        if (!isCatalogRow(row)) {
          throw new Error(`Invalid emoji catalog row at index ${index}`);
        }
        return { emoji: row.e, keywords: row.k, category: row.c };
      });
      return orgEmojis;
    })
    .catch((error: unknown) => {
      // Retry on the next open instead of caching the failed chunk load.
      orgEmojisPromise = null;
      throw error;
    });
  return orgEmojisPromise;
}

export function filterOrgEmojis(query: string): Emoji[] {
  const items = orgEmojis ?? [];
  const q = query.trim().toLowerCase();
  if (!q) return items;

  return items.filter((item) => {
    if (item.emoji.includes(q)) return true;
    return item.keywords.some((keyword) => keyword.includes(q));
  });
}

export function groupEmojisByCategory(
  items: Emoji[],
  translate: MsgTr,
): { id: EmojiCategoryId; label: string; items: Emoji[] }[] {
  const byCategory = new Map<EmojiCategoryId, Emoji[]>();
  for (const item of items) {
    const list = byCategory.get(item.category) ?? [];
    list.push(item);
    byCategory.set(item.category, list);
  }

  return EMOJI_CATEGORIES.flatMap((category) => {
    const itemsInCategory = byCategory.get(category.id);
    if (!itemsInCategory?.length) return [];
    return [
      { ...category, label: translate(category.label), items: itemsInCategory },
    ];
  });
}

export async function pickRandomOrgEmoji(): Promise<Emoji> {
  const items = await loadOrgEmojis();
  const index = Math.floor(Math.random() * items.length);
  const emoji = items[index];
  if (!emoji) {
    throw new Error("ORG_EMOJIS catalog is empty");
  }
  return emoji;
}
