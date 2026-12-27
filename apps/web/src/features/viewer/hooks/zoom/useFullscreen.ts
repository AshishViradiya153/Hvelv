"use client";

import * as React from "react";

import { useOptionalViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";

interface FullscreenReturn {
  isFullscreen: boolean;
  enterFullscreen: () => Promise<void>;
  exitFullscreen: () => Promise<void>;
  toggleFullscreen: () => Promise<void>;
  fullscreenBlocked: boolean;
}

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null | undefined;
  mozFullScreenElement?: Element | null | undefined;
  msFullscreenElement?: Element | null | undefined;
  webkitExitFullscreen?: (() => Promise<void> | void) | undefined;
  mozCancelFullScreen?: (() => Promise<void> | void) | undefined;
  msExitFullscreen?: (() => Promise<void> | void) | undefined;
}

interface FullscreenHTMLElement extends HTMLElement {
  webkitRequestFullscreen?: (() => Promise<void> | void) | undefined;
  mozRequestFullScreen?: (() => Promise<void> | void) | undefined;
  msRequestFullscreen?: (() => Promise<void> | void) | undefined;
}

function getFullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return (
    document.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement ||
    null
  );
}

async function requestElementFullscreen(element: HTMLElement) {
  const el = element as Partial<FullscreenHTMLElement>;
  if (el.requestFullscreen) return await el.requestFullscreen();
  if (el.webkitRequestFullscreen) return await el.webkitRequestFullscreen();
  if (el.mozRequestFullScreen) return await el.mozRequestFullScreen();
  if (el.msRequestFullscreen) return await el.msRequestFullscreen();
}

async function exitDocumentFullscreen() {
  const doc = document as Partial<FullscreenDocument>;
  if (doc.exitFullscreen) return await doc.exitFullscreen();
  if (doc.webkitExitFullscreen) return await doc.webkitExitFullscreen();
  if (doc.mozCancelFullScreen) return await doc.mozCancelFullScreen();
  if (doc.msExitFullscreen) return await doc.msExitFullscreen();
}

export function useFullscreen(
  targetRef: React.RefObject<HTMLElement | null>,
): FullscreenReturn {
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const session = useOptionalViewerSession();
  const screenFencingBlocked = session?.enableScreenFencing === true;

  React.useEffect(() => {
    const onChange = () => {
      setIsFullscreen(!!getFullscreenElement());
    };

    onChange();

    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);

    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  const enterFullscreen = React.useCallback(async () => {
    if (screenFencingBlocked) return;
    if (getFullscreenElement()) return;
    const el = targetRef.current;
    if (!el) return;
    try {
      await requestElementFullscreen(el);
    } catch (error) {
      console.warn("Failed to enter fullscreen", { error });
    }
  }, [targetRef, screenFencingBlocked]);

  const exitFullscreen = React.useCallback(async () => {
    if (!getFullscreenElement()) return;
    try {
      await exitDocumentFullscreen();
    } catch (error) {
      console.warn("Failed to exit fullscreen", { error });
    }
  }, []);

  const toggleFullscreen = React.useCallback(async () => {
    if (getFullscreenElement()) return await exitFullscreen();
    return await enterFullscreen();
  }, [enterFullscreen, exitFullscreen]);

  return {
    isFullscreen,
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,
    fullscreenBlocked: screenFencingBlocked,
  };
}
