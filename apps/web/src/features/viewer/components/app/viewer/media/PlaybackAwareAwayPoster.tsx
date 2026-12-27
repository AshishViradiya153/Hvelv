"use client";

import { useMediaStore } from "@hvelv/ui/videoPlayer";

import { AwayPoster } from "@/features/viewer/components/app/chrome/shell/boot/AwayPoster";
import { useViewerIdle } from "@/lib/tracking/viewerIdle";

export function PlaybackAwareAwayPoster({ isPreview }: { isPreview: boolean }) {
  const playbackStatus = useMediaStore((state) => state.status);
  const {
    isIdle: isSessionIdle,
    idleSince: sessionIdleSince,
    signalActivity: signalSessionActivity,
  } = useViewerIdle({
    enabled: !isPreview,
    keepActive: playbackStatus === "playing",
  });

  return (
    <AwayPoster
      isVisible={isSessionIdle}
      inactivityThreshold={60000}
      inactiveSince={sessionIdleSince}
      onDismiss={signalSessionActivity}
    />
  );
}
