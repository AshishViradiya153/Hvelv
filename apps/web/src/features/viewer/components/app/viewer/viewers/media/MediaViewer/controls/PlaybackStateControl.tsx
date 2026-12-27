import { Pause, Play, Repeat } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";
import {
  MediaControlButton,
  PlaybackControl,
  useMediaStore,
} from "@hvelv/ui/videoPlayer";

import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

export function PlaybackStateControl() {
  const messages = useViewerMessages();
  const status = useMediaStore((state) => state.status);

  const tooltip =
    status === "playing"
      ? messages.pause
      : status === "ended"
        ? messages.replay
        : status === "buffering"
          ? messages.buffering
          : messages.play;

  return (
    <PlaybackControl asChild>
      <MediaControlButton
        round
        tooltip={tooltip}
        icon={
          status === "playing" ? (
            <Pause className="size-4" />
          ) : status === "ended" ? (
            <Repeat className="size-4" />
          ) : status === "buffering" ? (
            <Spinner className="size-4" />
          ) : (
            <Play className="size-4" />
          )
        }
      />
    </PlaybackControl>
  );
}
