import { preload } from "react-dom";

import type { FirstPaintAs } from "@/features/viewer/shared/view/analytics/pageOneUrl.ts";

export function hintFirstPaint(url: string, as: FirstPaintAs): void {
  if (as === "fetch") {
    preload(url, {
      as: "fetch",
      crossOrigin: "anonymous",
      fetchPriority: "high",
    });
    return;
  }
  preload(url, { as: "image", fetchPriority: "high" });
}
