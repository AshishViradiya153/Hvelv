import "server-only";

/** Kit mode wins over next-themes localStorage (SYSTEM → matchMedia). */
import {
  normalizeAppearanceMode,
  type ResolvedAppearanceTheme,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";

/** Written by the boot script; read on the next /view SSR. */
export const VIEWER_COLOR_SCHEME_COOKIE = "hvelv-viewer-cs";

export type ViewerColorSchemeHint = ResolvedAppearanceTheme;

export function parseViewerColorSchemeHint(
  value: string | null | undefined,
): ViewerColorSchemeHint | null {
  if (value === "light" || value === "dark") return value;
  return null;
}

/** Inline blocking <script> body - keep dependency-free. */
export function appearanceBootScript(mode: string | null | undefined): string {
  const normalized = normalizeAppearanceMode(mode);
  const cookie = VIEWER_COLOR_SCHEME_COOKIE;
  return `(function(){try{var m=${JSON.stringify(normalized)};var dark=m==="DARK"||(m!=="LIGHT"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=dark?"dark":"light";var e=document.documentElement;if(!e.dataset.viewerThemeBoot){window.__HVELV_HTML_THEME__={dark:e.classList.contains("dark"),cs:e.style.colorScheme||""};e.dataset.viewerThemeBoot="1";}e.classList.add(r);e.classList.remove(r==="dark"?"light":"dark");e.style.colorScheme=r;e.setAttribute("data-viewer-theme",r);e.setAttribute("data-viewer-appearance",m);document.cookie=${JSON.stringify(`${cookie}=`)}+r+"; Path=/; Max-Age=31536000; SameSite=Lax";}catch(err){}})();`;
}

declare global {
  interface Window {
    __HVELV_HTML_THEME__?: { dark: boolean; cs: string } | undefined;
  }
}
