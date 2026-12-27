import { isUuid } from "@/lib/utils/isUuid";

/** Keyset position in the history list (createdAt desc, id desc). */
export type CampaignHistoryCursor = { createdAt: Date; id: string };

export function encodeCampaignHistoryCursor(
  cursor: CampaignHistoryCursor,
): string {
  return `${cursor.createdAt.toISOString()}|${cursor.id}`;
}

/** Null when the raw cursor is absent or malformed. */
export function parseCampaignHistoryCursor(
  raw: string | null | undefined,
): CampaignHistoryCursor | null {
  if (!raw) return null;
  const parts = raw.split("|");
  const afterAt = parts[0];
  const afterId = parts[1];
  if (parts.length !== 2 || !afterAt || !afterId || !isUuid(afterId)) {
    return null;
  }
  const createdAt = new Date(afterAt);
  if (Number.isNaN(createdAt.getTime())) return null;
  return { createdAt, id: afterId };
}
