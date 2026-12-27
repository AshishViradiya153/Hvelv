"use client";

import { ScreenProtector } from "@/features/viewer/components/app/chrome/shell/boot/ScreenProtector";

export function ScreenFencingGuard({ blocked }: { blocked: boolean }) {
  if (!blocked) return null;
  return <ScreenProtector />;
}
