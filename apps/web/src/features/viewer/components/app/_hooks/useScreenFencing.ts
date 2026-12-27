"use client";

import { useEffect, useEffectEvent, useMemo, useState } from "react";

import { cn } from "@hvelv/ui/lib/utils";

import { enableScreenshotProtection } from "@/features/viewer/components/app/shared/display/screenshotProtection";

interface ScreenFencingOptions {
  trackFocus?: boolean | undefined;
}

interface ScreenFencing {
  focused: boolean;
  blur: string;
  blocked: boolean;
}

export function useScreenFencing(
  guards: boolean,
  options: ScreenFencingOptions = {},
): ScreenFencing {
  const { trackFocus = true } = options;
  const [focused, setFocused] = useState(true);

  const hide = useEffectEvent(() => setFocused(false));
  const show = useEffectEvent(() => setFocused(true));

  useEffect(() => {
    if (!guards) return;

    if (!trackFocus) {
      return enableScreenshotProtection({});
    }

    return enableScreenshotProtection({
      onWindowBlur: hide,
      onWindowFocus: show,
      onDevToolsOpen: hide,
      onDevToolsClose: show,
    });
  }, [guards, trackFocus]);

  const blur = useMemo(
    () =>
      cn(
        guards &&
          trackFocus &&
          !focused &&
          "blur-xl transition-all duration-300",
      ),
    [guards, trackFocus, focused],
  );

  return { focused, blur, blocked: guards };
}
