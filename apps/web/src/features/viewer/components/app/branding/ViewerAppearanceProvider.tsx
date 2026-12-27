"use client";

import * as React from "react";

import type { ViewerColorSchemeHint } from "@/features/viewer/server/branding/viewerAppearanceBoot";
import { useSystemPrefersDark } from "@/features/viewer/shared/branding/useSystemPrefersDark.ts";
import {
  normalizeAppearanceMode,
  resolveAppearanceTheme,
  type ResolvedAppearanceTheme,
  type ViewerAppearanceMode,
  type ViewerBrandKit,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";

type ViewerResolvedTheme = ResolvedAppearanceTheme;

interface ViewerAppearance {
  mode: ViewerAppearanceMode;
  resolved: ViewerResolvedTheme;
  isDark: boolean;
}

const ViewerAppearanceContext = React.createContext<ViewerAppearance | null>(
  null,
);

/** Ref-counted <html> theme for /view: kit mode beats next-themes, restore on
 *  unmount. Prefer the `__HVELV_HTML_THEME__` boot-script snapshot. */
const htmlThemeDriver = (() => {
  let mounted = 0;
  let savedDark: boolean | null = null;
  let savedColorScheme = "";
  let applied: ViewerResolvedTheme | null = null;

  function snapshotFromDom(): { dark: boolean; cs: string } {
    const stashed = window.__HVELV_HTML_THEME__;
    if (stashed) {
      delete window.__HVELV_HTML_THEME__;
      return { dark: Boolean(stashed.dark), cs: stashed.cs || "" };
    }
    return {
      dark: document.documentElement.classList.contains("dark"),
      cs: document.documentElement.style.colorScheme,
    };
  }

  function apply(resolved: ViewerResolvedTheme) {
    if (typeof document === "undefined") return;
    if (mounted === 0) {
      const snap = snapshotFromDom();
      savedDark = snap.dark;
      savedColorScheme = snap.cs;
    }
    mounted += 1;
    applied = resolved;
    document.documentElement.classList.toggle("dark", resolved === "dark");
    document.documentElement.classList.toggle("light", resolved === "light");
    document.documentElement.style.colorScheme = resolved;
  }

  function release() {
    if (typeof document === "undefined") return;
    mounted = Math.max(0, mounted - 1);
    if (mounted > 0) return;
    if (savedDark == null) return;
    document.documentElement.classList.toggle("dark", savedDark);
    document.documentElement.classList.toggle("light", !savedDark);
    document.documentElement.style.colorScheme = savedColorScheme;
    delete document.documentElement.dataset["viewerThemeBoot"];
    savedDark = null;
    savedColorScheme = "";
    applied = null;
  }

  function sync(resolved: ViewerResolvedTheme) {
    if (typeof document === "undefined") return;
    if (applied !== resolved && mounted > 0) {
      applied = resolved;
      document.documentElement.classList.toggle("dark", resolved === "dark");
      document.documentElement.classList.toggle("light", resolved === "light");
      document.documentElement.style.colorScheme = resolved;
    }
  }

  return { apply, release, sync };
})();

function ViewerHtmlTheme({
  resolved,
  deferHtml,
}: {
  resolved: ViewerResolvedTheme;
  /** Boot script owns <html> until SYSTEM is ready. */
  deferHtml: boolean;
}) {
  React.useLayoutEffect(() => {
    if (deferHtml) return;
    htmlThemeDriver.apply(resolved);
    return () => {
      htmlThemeDriver.release();
    };
  }, [deferHtml, resolved]);
  React.useLayoutEffect(() => {
    if (deferHtml) return;
    htmlThemeDriver.sync(resolved);
  }, [resolved, deferHtml]);
  return null;
}

export function ViewerAppearanceProvider({
  brandKit,
  colorSchemeHint = null,
  children,
}: {
  brandKit?: ViewerBrandKit | null | undefined;
  colorSchemeHint?: ViewerColorSchemeHint | null | undefined;
  children: React.ReactNode;
}) {
  const mode = normalizeAppearanceMode(brandKit?.appearanceMode);
  const systemIsDarkLive = useSystemPrefersDark();

  // SYSTEM: cookie hint on SSR; otherwise defer scope until mount.
  const hintDark = colorSchemeHint === "dark";
  const hasHint = colorSchemeHint === "light" || colorSchemeHint === "dark";
  const systemReady = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => mode !== "SYSTEM",
  );

  const systemIsDark =
    mode === "SYSTEM"
      ? systemReady
        ? systemIsDarkLive
        : hasHint
          ? hintDark
          : false
      : false;

  const resolved = resolveAppearanceTheme(mode, systemIsDark);
  const isDark = resolved === "dark";
  const deferHtml = mode === "SYSTEM" && !systemReady && !hasHint;

  // No hint: inherit tokens from boot-script html until ready.
  const scopeClass = deferHtml ? undefined : isDark ? "dark" : "light";

  const value = React.useMemo<ViewerAppearance>(
    () => ({
      mode,
      resolved,
      isDark,
    }),
    [mode, resolved, isDark],
  );

  return (
    <ViewerAppearanceContext.Provider value={value}>
      <ViewerHtmlTheme resolved={resolved} deferHtml={deferHtml} />
      {/* display:contents - theme anchor without layout box */}
      <div
        className={scopeClass}
        style={{
          display: "contents",
          colorScheme: scopeClass ? resolved : undefined,
        }}
        data-viewer-theme={scopeClass ? resolved : undefined}
        data-viewer-appearance={mode}
        suppressHydrationWarning
      >
        {children}
      </div>
    </ViewerAppearanceContext.Provider>
  );
}

export function useViewerAppearance(): ViewerAppearance {
  const ctx = React.useContext(ViewerAppearanceContext);
  if (ctx) return ctx;
  const systemIsDark =
    typeof window !== "undefined" &&
    Boolean(window.matchMedia("(prefers-color-scheme: dark)").matches);
  const resolved = resolveAppearanceTheme("SYSTEM", systemIsDark);
  return { mode: "SYSTEM", resolved, isDark: resolved === "dark" };
}

export function useViewerResolvedTheme(): ViewerResolvedTheme {
  return useViewerAppearance().resolved;
}
