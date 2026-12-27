"use client";

import * as React from "react";

import { detectTz } from "@/lib/localization/tz";

// Publishes detected zone for server-side watermark stamps (img loads carry no header).
export function ViewerTimezoneCookie() {
  React.useEffect(() => {
    const zone = detectTz();
    const existing = document.cookie
      .split("; ")
      .find((part) => part.startsWith("hvelv-viewer-tz="));
    if (existing === `hvelv-viewer-tz=${encodeURIComponent(zone)}`) return;
    document.cookie = `hvelv-viewer-tz=${encodeURIComponent(zone)}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Lax`;
  }, []);
  return null;
}
