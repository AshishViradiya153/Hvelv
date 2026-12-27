import { useEffect } from "react";

import { resolvePlaybackUrl, useMediaStore } from "@hvelv/ui/videoPlayer";

import { sharedRemintAssetToken } from "@/features/viewer/hooks/load/preloadImageWithRemint";
import { documentIdFromUrl } from "@/features/viewer/shared/view/links/loads/documentIdFromUrl.ts";
import { refreshAssetUrl } from "@/features/viewer/shared/view/links/loads/refreshAssetUrl.ts";

/** Assigns `src` onto the media element held by the player store. */
export function MediaElement({ src }: { src: string }) {
  const mediaRef = useMediaStore((state) => state.mediaRef);

  useEffect(() => {
    const mediaElement = mediaRef.current;
    if (!mediaElement) return;

    if (!src) {
      mediaElement.removeAttribute("src");
      return;
    }

    const resolved = resolvePlaybackUrl(src);
    if (!resolved) {
      console.error("Invalid playback URL:", src);
      return;
    }

    if (mediaElement.src === resolved || mediaElement.currentSrc === resolved) {
      return;
    }

    let cancelled = false;
    let retried = false;
    const onError = () => {
      // One-shot: a loop of error→mint→error (revoked/policy-changed)
      // would burn the per-link mint budget at network pace.
      if (retried) return;
      retried = true;
      try {
        const url = new URL(resolved, window.location.origin);
        const parts = url.pathname.split("/");
        const viewIndex = parts.indexOf("view");
        const linkId = viewIndex >= 0 ? parts[viewIndex + 1] : null;
        if (!linkId) return;
        void sharedRemintAssetToken(linkId, {
          assetToken: url.searchParams.get("assetToken"),
          documentId: documentIdFromUrl(url.toString()),
        }).then((token) => {
          if (cancelled || !token) return;
          // Expiry-only failure: retry playback with the fresh token
          // instead of staying errored until remount.
          if (mediaElement.src === resolved) {
            mediaElement.src = refreshAssetUrl(src, token);
          }
        });
      } catch {
        // A malformed playback URL cannot carry a version claim.
      }
    };
    mediaElement.addEventListener("error", onError);
    mediaElement.src = src;

    return () => {
      cancelled = true;
      mediaElement.removeEventListener("error", onError);
      mediaElement.pause();
      mediaElement.removeAttribute("src");
      mediaElement.load();
    };
  }, [mediaRef, src]);

  return null;
}
