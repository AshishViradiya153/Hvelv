"use client";

import * as React from "react";
import type * as GlideDataGrid from "@glideapps/glide-data-grid";

export type GlideDataGridModule = typeof GlideDataGrid;

let glidePromise: Promise<GlideDataGridModule> | null = null;

export function loadGlideDataGrid(): Promise<GlideDataGridModule> {
  glidePromise ??= import("@glideapps/glide-data-grid").catch(
    (error: unknown) => {
      glidePromise = null;
      throw error;
    },
  );
  return glidePromise;
}

export function useGlideDataGrid(): {
  glide: GlideDataGridModule | null;
  loadError: string | null;
} {
  const [glide, setGlide] = React.useState<GlideDataGridModule | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let mounted = true;
    void loadGlideDataGrid()
      .then((module) => {
        if (mounted) setGlide(module);
      })
      .catch((error: unknown) => {
        if (mounted) {
          setLoadError(
            error instanceof Error ? error.message : "The grid failed to load.",
          );
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  return { glide, loadError };
}
