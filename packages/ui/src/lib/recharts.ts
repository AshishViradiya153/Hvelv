"use client";

import * as React from "react";

export type RechartsModule = typeof import("recharts");

let rechartsModule: RechartsModule | null = null;
let rechartsPromise: Promise<RechartsModule> | null = null;

function loadRecharts(): Promise<RechartsModule> {
  if (rechartsModule) {
    return Promise.resolve(rechartsModule);
  }

  rechartsPromise ??= import("recharts")
    .then((module) => {
      rechartsModule = module;
      return module;
    })
    .catch((error: unknown) => {
      rechartsPromise = null;
      throw error;
    });

  return rechartsPromise;
}

export function useRecharts(): RechartsModule | null {
  const [module, setModule] = React.useState<RechartsModule | null>(
    () => rechartsModule,
  );

  React.useEffect(() => {
    let mounted = true;

    loadRecharts()
      .then((loaded) => {
        if (mounted) {
          setModule(loaded);
        }
      })
      .catch((error: unknown) => {
        console.error("[recharts] failed to load", error);
      });

    return () => {
      mounted = false;
    };
  }, []);

  return module;
}
