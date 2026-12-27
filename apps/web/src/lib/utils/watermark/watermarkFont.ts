import "server-only";

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const FONT_FILES: Record<string, string> = {
  "liberation-sans": "LiberationSans-Regular.ttf",
  "liberation-sans-bold": "LiberationSans-Bold.ttf",
  "liberation-sans-italic": "LiberationSans-Italic.ttf",
  "liberation-sans-bold-italic": "LiberationSans-BoldItalic.ttf",
};

const FONT_ASSET_URLS: Record<string, URL> = {
  "LiberationSans-Regular.ttf": new URL(
    "./fonts/LiberationSans-Regular.ttf",
    import.meta.url,
  ),
  "LiberationSans-Bold.ttf": new URL(
    "./fonts/LiberationSans-Bold.ttf",
    import.meta.url,
  ),
  "LiberationSans-Italic.ttf": new URL(
    "./fonts/LiberationSans-Italic.ttf",
    import.meta.url,
  ),
  "LiberationSans-BoldItalic.ttf": new URL(
    "./fonts/LiberationSans-BoldItalic.ttf",
    import.meta.url,
  ),
};

const fontBytesCache = new Map<string, Promise<Uint8Array | null>>();

function loadFontBytes(fileName: string): Promise<Uint8Array | null> {
  const cached = fontBytesCache.get(fileName);
  if (cached) return cached;

  const promise = (async (): Promise<Uint8Array | null> => {
    const assetUrl = FONT_ASSET_URLS[fileName];
    if (!assetUrl) return null;
    try {
      const bytes = await readFile(fileURLToPath(assetUrl));
      return new Uint8Array(bytes);
    } catch {
      return null;
    }
  })();

  fontBytesCache.set(fileName, promise);
  return promise;
}

export async function loadWatermarkFontBytes(
  fontFamily?: string,
): Promise<Uint8Array | null> {
  const fileName =
    (fontFamily && FONT_FILES[fontFamily]) || "LiberationSans-Regular.ttf";
  const bytes = await loadFontBytes(fileName);
  if (!bytes) {
    console.warn(
      `[watermarkFont] Font "${fontFamily ?? "liberation-sans"}" not found; watermark will fall back to WinAnsi sanitization.`,
    );
  }
  return bytes;
}
