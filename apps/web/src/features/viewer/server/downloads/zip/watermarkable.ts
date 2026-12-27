import { detectOoxmlKind } from "@/lib/utils/watermark/ooxmlWatermark";

export type WatermarkableItem = {
  type: "pdf" | "image" | "video" | "audio" | "other";
  contentType?: string | null | undefined;
  zipPath?: string | undefined;
  isDirectory?: boolean | undefined;
};

/** Mirrors the worker's watermark branch: PDF/image stream, OOXML buffers, the rest fails. */
export function isWatermarkableItem(item: WatermarkableItem): boolean {
  if (item.isDirectory) return true;
  if (item.type === "pdf" || item.type === "image") return true;
  return (
    detectOoxmlKind({
      type: item.type,
      contentType: item.contentType ?? null,
    }) !== null
  );
}

/** Items the worker would refuse to watermark (empty = the export can run). */
export function unwatermarkableItems(
  items: readonly WatermarkableItem[],
): WatermarkableItem[] {
  return items.filter((item) => !isWatermarkableItem(item));
}
