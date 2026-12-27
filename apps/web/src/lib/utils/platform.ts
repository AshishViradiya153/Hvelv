import { useSyncExternalStore } from "react";

function getIsApplePlatform(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
}

function subscribeToApplePlatform(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  let snapshot = getIsApplePlatform();

  const checkForChange = () => {
    const next = getIsApplePlatform();
    if (next !== snapshot) {
      snapshot = next;
      onStoreChange();
    }
  };

  window.addEventListener("pageshow", checkForChange);

  return () => {
    window.removeEventListener("pageshow", checkForChange);
  };
}

export function useIsApplePlatform(): boolean {
  return useSyncExternalStore(
    subscribeToApplePlatform,
    getIsApplePlatform,
    () => false,
  );
}
