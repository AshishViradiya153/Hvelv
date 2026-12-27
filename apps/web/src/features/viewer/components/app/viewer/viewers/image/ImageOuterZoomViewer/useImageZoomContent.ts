"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
  type SyntheticEvent,
} from "react";

import { displaySize, scrollSize } from "@hvelv/ui/lib/viewerSize";

import { useRemintSrc } from "@/features/viewer/hooks/load/useRemintSrc";

interface ImageZoomContentOptions {
  file: string;
  linkId?: string | null | undefined;
  loadedImagesRef: RefObject<Set<string>>;
  zoom: number;
  maxWidth: number;
  viewportSize: { width: number; height: number };
  imageSidePaddingPx: number;
  imageGapPx: number;
}

export function useImageZoomContent({
  file,
  linkId,
  loadedImagesRef,
  zoom,
  maxWidth,
  viewportSize,
  imageSidePaddingPx,
  imageGapPx,
}: ImageZoomContentOptions) {
  const assetSrc = useRemintSrc(file, linkId);
  const displaySrc = assetSrc.src;
  const remintOnErrorRef = useRef(assetSrc.onError);
  const remintExhaustedRef = useRef(assetSrc.exhausted);
  useEffect(() => {
    remintOnErrorRef.current = assetSrc.onError;
    remintExhaustedRef.current = assetSrc.exhausted;
  }, [assetSrc.onError, assetSrc.exhausted]);

  const [naturalDimensions, setNaturalDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const [isCached, setIsCached] = useState(false);
  const [loadedImageUrl, setLoadedImageUrl] = useState<string | null>(null);
  const [errorImageUrl, setErrorImageUrl] = useState<string | null>(null);
  const cacheCheckTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [prevDisplaySrc, setPrevDisplaySrc] = useState(displaySrc);
  if (displaySrc !== prevDisplaySrc) {
    setPrevDisplaySrc(displaySrc);
    setIsCached(false);
    setLoadedImageUrl(null);
    setErrorImageUrl(null);
  }

  useEffect(() => {
    let cancelled = false;

    if (loadedImagesRef.current.has(displaySrc)) {
      queueMicrotask(() => {
        if (cancelled) return;
        setIsCached(true);
        setLoadedImageUrl(displaySrc);
        setErrorImageUrl(null);
      });
      return () => {
        cancelled = true;
        if (cacheCheckTimeoutRef.current) {
          clearTimeout(cacheCheckTimeoutRef.current);
        }
      };
    }

    if (cacheCheckTimeoutRef.current) {
      clearTimeout(cacheCheckTimeoutRef.current);
    }

    const testImg = new Image();
    testImg.src = displaySrc;

    const finishCached = (width?: number, height?: number) => {
      if (cancelled) return;
      if (width && height) {
        setNaturalDimensions({ width, height });
      }
      setIsCached(true);
      setLoadedImageUrl(displaySrc);
      setErrorImageUrl(null);
      loadedImagesRef.current.add(displaySrc);
    };

    if (testImg.complete && testImg.naturalWidth > 0) {
      queueMicrotask(() =>
        finishCached(testImg.naturalWidth, testImg.naturalHeight),
      );
      return () => {
        cancelled = true;
        testImg.onload = null;
        if (cacheCheckTimeoutRef.current) {
          clearTimeout(cacheCheckTimeoutRef.current);
        }
      };
    }

    // Short delay after assigning img.src: `complete` may not be true immediately.
    const checkTimeout = setTimeout(() => {
      if (cancelled) return;
      if (testImg.complete && testImg.naturalWidth > 0) {
        finishCached(testImg.naturalWidth, testImg.naturalHeight);
      }
    }, 50);

    cacheCheckTimeoutRef.current = checkTimeout;

    testImg.onload = () => {
      if (cancelled) return;
      if (testImg.naturalWidth > 0) {
        finishCached(testImg.naturalWidth, testImg.naturalHeight);
      }
    };

    testImg.onerror = () => {
      if (cancelled) return;
      if (!remintExhaustedRef.current) {
        remintOnErrorRef.current();
      }
    };

    return () => {
      cancelled = true;
      testImg.onload = null;
      testImg.onerror = null;
      if (cacheCheckTimeoutRef.current) {
        clearTimeout(cacheCheckTimeoutRef.current);
      }
    };
  }, [displaySrc, loadedImagesRef]);

  const handleImageLoad = useCallback(
    (e: SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (img.complete && img.naturalWidth > 0) {
        setNaturalDimensions({
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
        setLoadedImageUrl(displaySrc);
        setErrorImageUrl(null);
        loadedImagesRef.current.add(displaySrc);
      }
    },
    [displaySrc, loadedImagesRef],
  );

  const handleImageError = useCallback(() => {
    if (!assetSrc.exhausted) {
      assetSrc.onError();
      return;
    }
    setErrorImageUrl(displaySrc);
    setLoadedImageUrl(null);
  }, [assetSrc, displaySrc]);

  const imageLoaded = loadedImageUrl === displaySrc;
  const imageError = errorImageUrl === displaySrc;
  const showSkeleton = !isCached && !imageLoaded && !imageError;

  const size = useMemo(
    () =>
      displaySize({
        natural: naturalDimensions,
        contentWidth: maxWidth,
        zoom,
      }),
    [naturalDimensions, maxWidth, zoom],
  );

  const canvas = useMemo(
    () =>
      scrollSize({
        viewport: viewportSize,
        display: size,
        padding: imageSidePaddingPx,
        gap: imageGapPx,
      }),
    [viewportSize, size, imageSidePaddingPx, imageGapPx],
  );

  return {
    displaySrc,
    handleImageLoad,
    handleImageError,
    imageLoaded,
    imageError,
    showSkeleton,
    size,
    canvas,
  };
}
