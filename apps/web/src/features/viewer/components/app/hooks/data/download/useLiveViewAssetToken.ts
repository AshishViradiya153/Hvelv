"use client";

import * as React from "react";

import {
  getAssetToken,
  subscribeAssetToken,
} from "@/lib/tracking/syncViewAssetCookie";

/** Live view-asset token: follows the shared remint store, seeded by the SSR token. */
export function useLiveViewAssetToken(
  linkId: string,
  initialToken?: string | null,
): [
  string | undefined,
  React.Dispatch<React.SetStateAction<string | undefined>>,
] {
  const subscribe = React.useCallback(
    (onChange: () => void) => subscribeAssetToken(linkId, onChange),
    [linkId],
  );
  const snapshot = React.useCallback(() => getAssetToken(linkId), [linkId]);
  const storeToken = React.useSyncExternalStore(subscribe, snapshot, snapshot);

  const [seedToken, setSeedToken] = React.useState<string | undefined>(
    initialToken ?? undefined,
  );
  const [prevInitialToken, setPrevInitialToken] = React.useState(initialToken);
  if (initialToken !== prevInitialToken) {
    setPrevInitialToken(initialToken);
    setSeedToken(initialToken ?? undefined);
  }

  return [storeToken ?? seedToken, setSeedToken];
}
