import { useState } from "react";

import {
  Duration,
  Elapsed,
  Remaining,
  useMediaStore,
} from "@hvelv/ui/videoPlayer";

import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

export function TimelineTimeDisplay() {
  const messages = useViewerMessages();
  const [showRemaining, setShowRemaining] = useState(false);
  const duration = useMediaStore((state) => state.duration);

  if (!duration || duration === 0) {
    return null;
  }

  return (
    <div className="flex items-center gap-1 text-xs font-medium whitespace-nowrap text-white">
      <Elapsed className="text-white tabular-nums" />
      <span className="text-white/60">/</span>
      <button
        type="button"
        aria-label={
          showRemaining
            ? messages.showTotalDuration
            : messages.showRemainingTime
        }
        aria-pressed={showRemaining}
        className="cursor-pointer rounded bg-transparent p-0 text-white tabular-nums transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:ring-white/20 focus-visible:outline-none active:scale-[0.97]"
        onClick={() => {
          setShowRemaining(!showRemaining);
        }}
      >
        {showRemaining ? (
          <Remaining className="text-xs font-medium text-white tabular-nums" />
        ) : (
          <Duration className="text-xs font-medium text-white tabular-nums" />
        )}
      </button>
    </div>
  );
}
