"use client";

export function resolvePlaybackUrl(src: string): string | null {
  let resolved: URL;
  try {
    resolved = new URL(src, window.location.href);
  } catch {
    return null;
  }

  // Guards against non-http protocols (e.g. javascript:) reaching the element.
  if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
    return null;
  }

  return resolved.href;
}

export function isControlInteraction(target: HTMLElement): boolean {
  return (
    target.closest('[data-layout-type="controls-container"]') !== null ||
    target.closest("button") !== null ||
    target.closest('[role="slider"]') !== null ||
    target.closest('[role="button"]') !== null
  );
}
