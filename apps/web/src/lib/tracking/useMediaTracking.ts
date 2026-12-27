"use client";

import { useCallback, useEffect, useEffectEvent, useRef } from "react";
import { nanoid } from "nanoid";
import { useDebouncedCallback } from "use-debounce";

import { analyticsProofFor } from "@/lib/tracking/analyticsProofStore";
import { postAnalyticsJson } from "@/lib/tracking/sendBeaconJson";
import { VIDEO_EVENT_TYPES } from "@/lib/tracking/videoEventTypes";

const VIDEO_VIEW_URL = "/api/analytics/record-video-view";

export type MediaTrackingContext = {
  linkId: string;
  documentId: string;
  viewId: string;
  viewerId?: string | null | undefined;
  dataroomId?: string | null | undefined;
  organizationId?: string | null | undefined;
  versionNumber?: number | undefined;
  isPreview?: boolean | undefined;
};

export type TrackingState = {
  mediaRef: React.RefObject<HTMLMediaElement | null>;
  muted: boolean;
  playbackRate: number;
  volume: number;
};

type StateOverride = {
  isMuted?: boolean | undefined;
  playbackRate?: number | undefined;
  isFocused?: boolean | undefined;
  isFullscreen?: boolean | undefined;
};

export function useMediaTracking(
  config: MediaTrackingContext,
  state: TrackingState,
  opts: { supportsFullscreen: boolean },
) {
  const supportsFullscreen = opts.supportsFullscreen;
  const {
    linkId,
    documentId,
    viewId,
    viewerId,
    dataroomId,
    organizationId,
    versionNumber = 1,
    isPreview = false,
  } = config;

  const { mediaRef, playbackRate, volume, muted } = state;

  const elementRef = useRef<HTMLMediaElement | null>(null);
  useEffect(() => {
    if (mediaRef.current) elementRef.current = mediaRef.current;
  }, [mediaRef]);

  const lastTrackingTimeRef = useRef<number>(0);
  const isPlayingRef = useRef(false);
  const currentPositionRef = useRef<number>(0);

  const hasTrackedLoadedRef = useRef(false);
  const hasFlushedOnHiddenRef = useRef(false);
  const hasSentUnloadPlayedRef = useRef(false);
  const isFocusedRef = useRef(true);
  const isFullscreenRef = useRef(false);

  const lastPlayTimeRef = useRef(0);
  const lastPauseTimeRef = useRef(0);
  const lastTimeupdateTimeRef = useRef(0);

  const configRef = useRef(config);
  const playbackRateRef = useRef(playbackRate);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);

  useEffect(() => {
    configRef.current = {
      linkId,
      documentId,
      viewId,
      viewerId,
      dataroomId,
      organizationId,
      versionNumber,
      isPreview,
    };
    playbackRateRef.current = playbackRate;
    volumeRef.current = volume;
    mutedRef.current = muted;
  }, [
    linkId,
    documentId,
    viewId,
    viewerId,
    dataroomId,
    organizationId,
    versionNumber,
    isPreview,
    playbackRate,
    volume,
    muted,
  ]);

  const trackEvent = useCallback(
    (
      eventType: (typeof VIDEO_EVENT_TYPES)[number],
      endTime?: number,
      useBeacon = false,
      skipUpdateLastTrackingTime = false,
      stateOverride?: StateOverride,
      startTimeOverride?: number,
    ) => {
      if (configRef.current.isPreview) return;
      if (!elementRef.current) return;

      const media = elementRef.current;

      const currentTime = media.currentTime || 0;

      const eventId = `vv_${nanoid()}`;
      const isPlaybackEvent = eventType === "played";

      if (!isPlaybackEvent) {
        const currentPosition = Math.round(currentTime);
        const payload = {
          eventId,
          linkId: configRef.current.linkId,
          documentId: configRef.current.documentId,
          viewId: configRef.current.viewId,
          viewerId: configRef.current.viewerId || null,
          dataroomId: configRef.current.dataroomId || null,
          organizationId: configRef.current.organizationId || null,
          versionNumber: configRef.current.versionNumber,
          time: Date.now(),
          eventType,
          startTime: currentPosition,
          endTime: currentPosition,
          playbackRate: playbackRateRef.current,
          volume: volumeRef.current,
          isMuted: mutedRef.current,
          isFocused: isFocusedRef.current,
          isFullscreen: supportsFullscreen ? isFullscreenRef.current : false,
          isPreview: configRef.current.isPreview,
          proof: analyticsProofFor(configRef.current.viewId),
        };

        postAnalyticsJson(VIDEO_VIEW_URL, payload, useBeacon);
        return;
      }
      const startTime =
        startTimeOverride !== undefined
          ? startTimeOverride
          : Math.round(lastTrackingTimeRef.current);
      const finalEndTime =
        endTime !== undefined ? Math.round(endTime) : Math.round(currentTime);

      if (startTime >= finalEndTime || finalEndTime - startTime < 1) {
        lastTrackingTimeRef.current = finalEndTime;
        return;
      }

      const playedMuted =
        stateOverride?.isMuted !== undefined
          ? stateOverride.isMuted
          : media.muted;
      const playedRate =
        stateOverride?.playbackRate !== undefined
          ? stateOverride.playbackRate
          : media.playbackRate;
      const playedFocused =
        stateOverride?.isFocused !== undefined
          ? stateOverride.isFocused
          : isFocusedRef.current;
      const playedFullscreen = supportsFullscreen
        ? stateOverride?.isFullscreen !== undefined
          ? stateOverride.isFullscreen
          : isFullscreenRef.current
        : false;

      const payload = {
        eventId,
        linkId: configRef.current.linkId,
        documentId: configRef.current.documentId,
        viewId: configRef.current.viewId,
        viewerId: configRef.current.viewerId || null,
        dataroomId: configRef.current.dataroomId || null,
        organizationId: configRef.current.organizationId || null,
        versionNumber: configRef.current.versionNumber,
        time: Date.now(),
        eventType,
        startTime,
        endTime: finalEndTime,
        playbackRate: playedRate,
        volume: volumeRef.current,
        isMuted: playedMuted,
        isFocused: playedFocused,
        isFullscreen: playedFullscreen,
        isPreview: configRef.current.isPreview,
        proof: analyticsProofFor(configRef.current.viewId),
      };

      if (!skipUpdateLastTrackingTime) {
        lastTrackingTimeRef.current = finalEndTime;
      }

      postAnalyticsJson(VIDEO_VIEW_URL, payload, useBeacon);
    },
    [supportsFullscreen],
  );

  const trackEventPlayed = useDebouncedCallback((endTime?: number) => {
    trackEvent("played", endTime);
  }, 1000);

  const trackEventSeeked = useDebouncedCallback(() => {
    trackEvent("seeked");
  }, 500);

  const trackEventRateChanged = useDebouncedCallback(() => {
    trackEvent("rate_changed");
  }, 500);

  const trackEventVolume = useDebouncedCallback(
    (eventType: "volume_up" | "volume_down") => {
      trackEvent(eventType);
    },
    500,
  );

  const trackEventWrapper = useEffectEvent(
    (
      eventType: (typeof VIDEO_EVENT_TYPES)[number],
      endTime?: number,
      useBeacon = false,
    ) => {
      if (useBeacon) {
        trackEvent(eventType, endTime, useBeacon);
        return;
      }

      switch (eventType) {
        case "played":
          trackEventPlayed(endTime);
          break;
        case "seeked":
          trackEventSeeked();
          break;
        case "rate_changed":
          trackEventRateChanged();
          break;
        case "volume_up":
        case "volume_down":
          trackEventVolume(eventType);
          break;
        case "muted":
        case "unmuted":
        case "focus":
        case "blur":
          trackEvent(eventType, endTime, useBeacon);
          break;
        case "loaded":
          // loadedmetadata only arms the tracking gate; no event is sent.
          break;
        case "enterfullscreen":
        case "exitfullscreen":
          if (supportsFullscreen) {
            trackEvent(eventType, endTime, useBeacon);
          }
          break;
        default:
          trackEvent(eventType, endTime, useBeacon);
      }
    },
  );

  useEffect(() => {
    if (!elementRef.current || hasTrackedLoadedRef.current) return;

    const media = elementRef.current;

    const handleLoad = () => {
      if (hasTrackedLoadedRef.current) return;
      hasTrackedLoadedRef.current = true;
    };

    media.addEventListener("loadedmetadata", handleLoad, { once: true });
    media.addEventListener("canplay", handleLoad, { once: true });

    return () => {
      media.removeEventListener("loadedmetadata", handleLoad);
      media.removeEventListener("canplay", handleLoad);
    };
  }, [mediaRef]);

  useEffect(() => {
    if (!elementRef.current) return;

    const media = elementRef.current;

    const handleTimeUpdate = () => {
      const currentTime = Math.max(0, Math.round(media.currentTime || 0));
      currentPositionRef.current = currentTime;

      const now = Date.now();
      const isActuallyPlaying =
        isPlayingRef.current && !media.paused && !media.ended;
      if (isActuallyPlaying && now - lastTimeupdateTimeRef.current >= 10000) {
        trackEvent("played");
        lastTimeupdateTimeRef.current = now;
      }
    };

    media.addEventListener("timeupdate", handleTimeUpdate, { passive: true });

    return () => {
      media.removeEventListener("timeupdate", handleTimeUpdate);
    };
  }, [mediaRef, trackEvent]);

  const pauseTimeoutIdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasPlayedRef = useRef(false);

  useEffect(() => {
    if (!elementRef.current) return;

    const media = elementRef.current;

    const handlePlay = () => {
      const now = Date.now();
      const currentTime = Math.max(0, Math.round(media.currentTime || 0));
      currentPositionRef.current = currentTime;
      lastTimeupdateTimeRef.current = now;
      mutedRef.current = media.muted;
      playbackRateRef.current = media.playbackRate;
      if (hasPlayedRef.current) {
        const lastTracked = lastTrackingTimeRef.current;
        if (currentTime - lastTracked >= 1) {
          trackEvent("played", currentTime);
        }
      }

      isPlayingRef.current = true;
      lastTrackingTimeRef.current = currentTime;
      hasPlayedRef.current = true;
      lastPlayTimeRef.current = now;

      if (pauseTimeoutIdRef.current) {
        clearTimeout(pauseTimeoutIdRef.current);
        pauseTimeoutIdRef.current = null;
      }
    };

    media.addEventListener("play", handlePlay, { passive: true });

    return () => {
      media.removeEventListener("play", handlePlay);
    };
  }, [mediaRef, trackEvent]);

  useEffect(() => {
    if (!elementRef.current) return;

    const media = elementRef.current;

    const handlePause = () => {
      const now = Date.now();
      const currentTime = Math.max(0, Math.round(media.currentTime || 0));
      currentPositionRef.current = currentTime;

      const wasPlaying = isPlayingRef.current;
      isPlayingRef.current = false;

      if (!wasPlaying || now - lastPauseTimeRef.current < 1000) return;
      lastPauseTimeRef.current = now;

      if (pauseTimeoutIdRef.current) clearTimeout(pauseTimeoutIdRef.current);
      pauseTimeoutIdRef.current = setTimeout(() => {
        pauseTimeoutIdRef.current = null;
        trackEventWrapper("played");
      }, 100);
    };

    media.addEventListener("pause", handlePause, { passive: true });

    return () => {
      if (pauseTimeoutIdRef.current) {
        clearTimeout(pauseTimeoutIdRef.current);
        pauseTimeoutIdRef.current = null;
      }
      media.removeEventListener("pause", handlePause);
    };
  }, [mediaRef]);

  useEffect(() => {
    if (!elementRef.current) return;

    const media = elementRef.current;

    const handleEnded = () => {
      if (!isPlayingRef.current) return;
      isPlayingRef.current = false;
      const currentTime = Math.max(0, Math.round(media.currentTime || 0));
      currentPositionRef.current = currentTime;
      trackEventWrapper("played", currentTime);
    };

    media.addEventListener("ended", handleEnded, { passive: true });

    return () => {
      media.removeEventListener("ended", handleEnded);
    };
  }, [mediaRef]);

  useEffect(() => {
    if (!elementRef.current) return;

    const media = elementRef.current;

    let seekOriginTime: number | null = null;
    let isSeeking = false;

    const handleSeeking = () => {
      if (isSeeking) return;
      isSeeking = true;

      const positionBeforeSeek =
        currentPositionRef.current ||
        Math.max(0, Math.round(media.currentTime || 0));
      const lastTracked = lastTrackingTimeRef.current;

      const newPosition = Math.max(0, Math.round(media.currentTime || 0));
      seekOriginTime = positionBeforeSeek;

      const isSeekingForward = newPosition > positionBeforeSeek;
      const isSeekingBackward = newPosition < positionBeforeSeek;

      if (isSeekingForward) {
        if (
          positionBeforeSeek > lastTracked &&
          positionBeforeSeek - lastTracked >= 1
        ) {
          trackEvent("played", positionBeforeSeek, false, true);
        }
        lastTrackingTimeRef.current = newPosition;
      } else if (isSeekingBackward) {
        if (
          lastTracked < positionBeforeSeek &&
          positionBeforeSeek - lastTracked >= 1
        ) {
          trackEvent("played", positionBeforeSeek, false, true);
        }
        lastTrackingTimeRef.current = newPosition;
        currentPositionRef.current = newPosition;
      } else {
        lastTrackingTimeRef.current = newPosition;
        currentPositionRef.current = newPosition;
      }
    };

    const handleSeeked = () => {
      if (!isSeeking) return;

      const newPosition = Math.max(0, Math.round(media.currentTime || 0));
      currentPositionRef.current = newPosition;

      if (
        seekOriginTime !== null &&
        Math.abs(seekOriginTime - newPosition) > 1
      ) {
        trackEventWrapper("seeked");
      }

      seekOriginTime = null;
      isSeeking = false;
    };

    media.addEventListener("seeking", handleSeeking, { passive: true });
    media.addEventListener("seeked", handleSeeked, { passive: true });

    return () => {
      media.removeEventListener("seeking", handleSeeking);
      media.removeEventListener("seeked", handleSeeked);
    };
  }, [mediaRef, trackEvent]);

  /** Boundary flush shared by rate/mute/focus/blur transitions: accounts
   * the elapsed span at the previous state before the state flips. */
  const flushPlayedBoundary = useCallback(
    (
      overrides?:
        | { playbackRate?: number; isMuted?: boolean; isFocused?: boolean }
        | undefined,
      opts?: { requireLoaded?: boolean | undefined },
    ) => {
      const media = elementRef.current;
      if (!media) return;
      const lastTracked = lastTrackingTimeRef.current;
      const boundaryTime = Math.max(0, Math.floor(media.currentTime || 0));
      lastTrackingTimeRef.current = boundaryTime;
      if (opts?.requireLoaded && !hasTrackedLoadedRef.current) return;
      if (lastTracked < boundaryTime && boundaryTime - lastTracked >= 1) {
        trackEvent("played", boundaryTime, false, true, overrides, lastTracked);
      }
    },
    [trackEvent],
  );

  const lastPlaybackRateRef = useRef(playbackRate);
  useEffect(() => {
    if (Math.abs(playbackRate - lastPlaybackRateRef.current) <= 0.01) return;
    const previousRate = lastPlaybackRateRef.current;
    lastPlaybackRateRef.current = playbackRate;

    if (elementRef.current && hasTrackedLoadedRef.current) {
      flushPlayedBoundary({ playbackRate: previousRate });
    }
    trackEventWrapper("rate_changed");
  }, [playbackRate, mediaRef, trackEvent, flushPlayedBoundary]);

  const lastVolumeRef = useRef(volume);
  useEffect(() => {
    const previousVolume = lastVolumeRef.current;
    lastVolumeRef.current = volume;
    if (muted) return;

    if (Math.abs(volume - previousVolume) > 0.05) {
      trackEventWrapper(volume > previousVolume ? "volume_up" : "volume_down");
    }
  }, [volume, muted]);

  const lastMutedRef = useRef(muted);
  useEffect(() => {
    if (muted === lastMutedRef.current) return;
    const previousMuted = lastMutedRef.current;
    lastMutedRef.current = muted;

    if (!elementRef.current) return;
    flushPlayedBoundary({ isMuted: previousMuted }, { requireLoaded: true });
    trackEventWrapper(muted ? "muted" : "unmuted");
  }, [muted, mediaRef, trackEvent, flushPlayedBoundary]);

  useEffect(() => {
    const handleFocus = () => {
      const previousFocused = isFocusedRef.current;
      isFocusedRef.current = true;
      if (!hasTrackedLoadedRef.current || !elementRef.current) return;

      const media = elementRef.current;
      if (media.paused || media.ended) return;

      flushPlayedBoundary({ isFocused: previousFocused });
      trackEventWrapper("focus");
    };

    const handleBlur = () => {
      const previousFocused = isFocusedRef.current;
      isFocusedRef.current = false;
      if (
        hasTrackedLoadedRef.current &&
        isPlayingRef.current &&
        elementRef.current
      ) {
        const media = elementRef.current;
        if (!media.paused && !media.ended) {
          flushPlayedBoundary({ isFocused: previousFocused });
          trackEventWrapper("blur");
        }
      }
    };

    window.addEventListener("focus", handleFocus);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("blur", handleBlur);
    };
  }, [mediaRef, trackEvent, flushPlayedBoundary]);

  useEffect(() => {
    if (!supportsFullscreen) return;
    const handleFullscreenChange = () => {
      const isFullscreen = !!document.fullscreenElement;
      if (isFullscreen === isFullscreenRef.current) return;
      const previousFullscreen = isFullscreenRef.current;
      isFullscreenRef.current = isFullscreen;

      if (elementRef.current && hasTrackedLoadedRef.current) {
        const media = elementRef.current;
        const lastTracked = lastTrackingTimeRef.current;
        const boundaryTime = Math.max(0, Math.floor(media.currentTime || 0));
        lastTrackingTimeRef.current = boundaryTime;
        if (
          lastTracked < boundaryTime &&
          boundaryTime - lastTracked >= 1 &&
          !media.paused &&
          !media.ended
        ) {
          trackEvent(
            "played",
            boundaryTime,
            false,
            true,
            {
              isFullscreen: previousFullscreen,
            },
            lastTracked,
          );
        }
      }
      trackEventWrapper(isFullscreen ? "enterfullscreen" : "exitfullscreen");
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [mediaRef, trackEvent, supportsFullscreen]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const isVisible = document.visibilityState === "visible";
      isFocusedRef.current = isVisible;

      if (!isVisible && !hasFlushedOnHiddenRef.current) {
        hasFlushedOnHiddenRef.current = true;
        if (isPlayingRef.current && elementRef.current) {
          const media = elementRef.current;
          if (!media.paused && !media.ended) {
            const endTime =
              currentPositionRef.current ||
              Math.max(0, Math.round(media.currentTime || 0));
            trackEvent("played", endTime, true);
          }
        }
      } else if (isVisible) {
        hasFlushedOnHiddenRef.current = false;
        if (
          hasTrackedLoadedRef.current &&
          elementRef.current &&
          !elementRef.current.paused &&
          !elementRef.current.ended
        ) {
          trackEventWrapper("focus");
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    const handlePageShow = () => {
      hasSentUnloadPlayedRef.current = false;
    };

    window.addEventListener("pageshow", handlePageShow);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pageshow", handlePageShow);
    };
  }, [trackEvent, mediaRef]);

  useEffect(() => {
    const handlePageUnload = () => {
      if (hasSentUnloadPlayedRef.current) return;
      hasSentUnloadPlayedRef.current = true;

      if (isPlayingRef.current && elementRef.current) {
        const media = elementRef.current;
        if (!media.paused && !media.ended) {
          const endTime =
            currentPositionRef.current ||
            Math.max(0, Math.round(media.currentTime || 0));
          trackEvent("played", endTime, true);
        }
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        handlePageUnload();
      }
    };

    const opts: AddEventListenerOptions = { capture: true };
    window.addEventListener("pagehide", handlePageUnload, opts);
    document.addEventListener("visibilitychange", onVisibility, opts);
    document.addEventListener("freeze", handlePageUnload, opts);

    return () => {
      window.removeEventListener("pagehide", handlePageUnload, opts);
      document.removeEventListener("visibilitychange", onVisibility, opts);
      document.removeEventListener("freeze", handlePageUnload, opts);
    };
  }, [trackEvent, mediaRef]);

  useEffect(() => {
    const mediaAtUnmount = elementRef.current;
    return () => {
      if (isPlayingRef.current && !hasSentUnloadPlayedRef.current) {
        hasSentUnloadPlayedRef.current = true;
        const endTime =
          currentPositionRef.current ||
          (mediaAtUnmount
            ? Math.max(0, Math.round(mediaAtUnmount.currentTime || 0))
            : 0);
        trackEvent("played", endTime, true);
      }
    };
  }, [trackEvent, mediaRef]);
}
