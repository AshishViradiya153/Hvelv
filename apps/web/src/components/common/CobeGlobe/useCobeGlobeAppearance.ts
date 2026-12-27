import * as React from "react";
import { useTheme } from "next-themes";

export function useCobeGlobeAppearance(dark: 0 | 1 | "auto") {
  const { resolvedTheme } = useTheme();
  const effectiveDark: 0 | 1 = React.useMemo(() => {
    if (dark !== "auto") return dark;
    if (resolvedTheme === "dark") return 1;
    if (resolvedTheme === "light") return 0;
    if (typeof window === "undefined") return 0;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? 1 : 0;
  }, [dark, resolvedTheme]);

  const supportsAnchorPositioning = React.useMemo(() => {
    if (typeof CSS === "undefined" || typeof CSS.supports !== "function") {
      return false;
    }
    return CSS.supports("position-anchor: --cobe-test");
  }, []);

  return { effectiveDark, supportsAnchorPositioning };
}
