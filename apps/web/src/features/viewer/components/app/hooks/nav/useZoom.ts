import { useCallback, useEffect, useRef, useState } from "react";

import { clamp as clampNumber } from "@hvelv/shared/lib/math";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

const DEFAULT_ZOOM = 0.9;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 3;
const MAC_CMD_KEY = "⌘";
const CTRL_KEY = "Ctrl";

interface ZoomOptions {
  defaultZoom?: number | undefined;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
  enabled?: boolean | undefined;
}

export function useZoom(options?: ZoomOptions) {
  const defaultZoom = options?.defaultZoom ?? DEFAULT_ZOOM;
  const minZoom = options?.minZoom ?? ZOOM_MIN;
  const maxZoom = options?.maxZoom ?? ZOOM_MAX;
  const enabled = options?.enabled ?? true;

  const [zoom, setZoom] = useState<number>(defaultZoom);
  const zoomRef = useRef<number>(defaultZoom);
  const previousZoomRef = useRef<number>(defaultZoom);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const zoomIn = useCallback(() => {
    const nextZoom = clampNumber(zoomRef.current + 0.25, minZoom, maxZoom);
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
  }, [minZoom, maxZoom]);

  const zoomOut = useCallback(() => {
    const nextZoom = clampNumber(zoomRef.current - 0.25, minZoom, maxZoom);
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
  }, [minZoom, maxZoom]);

  const zoomReset = useCallback(() => {
    zoomRef.current = defaultZoom;
    setZoom(defaultZoom);
  }, [defaultZoom]);

  const isMac =
    typeof window !== "undefined" &&
    navigator.platform.toUpperCase().indexOf("MAC") >= 0;
  const cmdKey = isMac ? MAC_CMD_KEY : CTRL_KEY;

  useKeyboardShortcut(
    ["+", "=", "meta+=", "meta++", "ctrl+=", "ctrl++"],
    () => zoomIn(),
    {
      enabled,
    },
  );
  useKeyboardShortcut(["-", "meta+-", "ctrl+-"], () => zoomOut(), {
    enabled,
  });
  useKeyboardShortcut(["meta+0", "ctrl+0", "0"], () => zoomReset(), {
    enabled,
  });

  return {
    zoom,
    setZoom,
    zoomRef,
    previousZoomRef,
    zoomIn,
    zoomOut,
    ZOOM_MIN: minZoom,
    ZOOM_MAX: maxZoom,
    cmdKey,
  };
}
