"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { sharedRemintAssetToken } from "@/features/viewer/hooks/load/preloadImageWithRemint";
import { assetTokenFromUrl } from "@/features/viewer/shared/view/links/loads/assetTokenFromUrl.ts";
import { documentIdFromUrl } from "@/features/viewer/shared/view/links/loads/documentIdFromUrl.ts";
import { refreshAssetUrl } from "@/features/viewer/shared/view/links/loads/refreshAssetUrl.ts";

export function useRemintSrc(src: string, linkId?: string | null) {
  const [effectiveSrc, setEffectiveSrc] = useState(src);
  const [exhausted, setExhausted] = useState(false);
  const remintingRef = useRef(false);
  const triedRef = useRef(false);
  const generationRef = useRef(0);
  const srcRef = useRef(src);
  const linkIdRef = useRef(linkId);

  useEffect(() => {
    srcRef.current = src;
    linkIdRef.current = linkId;
  }, [src, linkId]);

  const [prevSrc, setPrevSrc] = useState(src);
  if (src !== prevSrc) {
    setPrevSrc(src);
    setEffectiveSrc(src);
    setExhausted(false);
  }
  useLayoutEffect(() => {
    generationRef.current += 1;
    remintingRef.current = false;
    triedRef.current = false;
  }, [src]);

  const onError = useCallback(() => {
    const activeLinkId = linkIdRef.current;
    if (!activeLinkId || remintingRef.current || triedRef.current) {
      setExhausted(true);
      return;
    }

    triedRef.current = true;
    remintingRef.current = true;
    const gen = generationRef.current;
    void sharedRemintAssetToken(activeLinkId, {
      documentId: documentIdFromUrl(srcRef.current),
      assetToken: assetTokenFromUrl(srcRef.current),
    }).then((token) => {
      if (gen !== generationRef.current) return;
      remintingRef.current = false;
      if (!token) {
        setExhausted(true);
        return;
      }
      setEffectiveSrc(refreshAssetUrl(srcRef.current, token));
    });
  }, []);

  return useMemo(
    () => ({ src: effectiveSrc, onError, exhausted }),
    [effectiveSrc, onError, exhausted],
  );
}
