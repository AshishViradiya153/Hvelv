export function pageAssetUrl(page: {
  url?: string | undefined;
  file?: string | undefined;
}): string {
  return (page.file || page.url || "").trim();
}

function pageOneUrl(
  pages:
    | Array<{
        pageNumber: number;
        url?: string | undefined;
        file?: string | undefined;
      }>
    | null
    | undefined,
): string | null {
  if (!pages?.length) return null;
  const page1 = pages.find((p) => p.pageNumber === 1) ?? pages[0] ?? null;
  if (!page1) return null;
  const url = pageAssetUrl(page1);
  return url || null;
}

export type FirstPaintAs = "image" | "fetch";

export type FirstPaint = { url: string; as: FirstPaintAs };

type FirstPaintInput = {
  pages?:
    | Array<{
        pageNumber: number;
        url?: string | undefined;
        file?: string | undefined;
      }>
    | null
    | undefined;
  file?: string | null | undefined;
  fileType?: string | null | undefined;
};

/** Never invent nested gated URLs - only what the payload already exposes. */
export function firstPaint(input: FirstPaintInput): FirstPaint | null {
  const fromPages = pageOneUrl(input.pages);
  if (fromPages) return { url: fromPages, as: "image" };

  const file = input.file?.trim() ?? "";
  if (!file) return null;
  if (input.fileType === "image") return { url: file, as: "image" };
  if (input.fileType === "sheet") return { url: file, as: "fetch" };
  return null;
}
