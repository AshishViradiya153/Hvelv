import { FastForward } from "@hvelv/ui/components/icons";
import { MediaControlButton, SeekControl } from "@hvelv/ui/videoPlayer";

import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

import { dispatchSeek, SKIP_SECONDS } from "../seekEvents";

export function SkipForwardControl({
  disabled = false,
}: {
  disabled?: boolean | undefined;
}) {
  const messages = useViewerMessages();

  if (disabled) {
    return null;
  }

  return (
    <SeekControl
      offset={SKIP_SECONDS}
      shortcut="ArrowRight"
      asChild
      onClick={() => {
        dispatchSeek(SKIP_SECONDS);
      }}
    >
      <MediaControlButton
        tooltip={messages.forward10Seconds}
        icon={<FastForward className="size-4" />}
      />
    </SeekControl>
  );
}
