import { Rewind } from "@hvelv/ui/components/icons";
import { MediaControlButton, SeekControl } from "@hvelv/ui/videoPlayer";

import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

import { dispatchSeek, SKIP_SECONDS } from "../seekEvents";

export function SkipBackwardControl() {
  const messages = useViewerMessages();

  return (
    <SeekControl
      offset={-SKIP_SECONDS}
      shortcut="ArrowLeft"
      asChild
      onClick={() => {
        dispatchSeek(-SKIP_SECONDS);
      }}
    >
      <MediaControlButton
        tooltip={messages.rewind10Seconds}
        icon={<Rewind className="size-4" />}
      />
    </SeekControl>
  );
}
