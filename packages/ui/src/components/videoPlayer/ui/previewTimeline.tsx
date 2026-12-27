"use client";

import {
  Buffered,
  TimelineProgress,
  TimelineRoot,
  TimelineThumb,
  TimelineTrack,
} from "./timelineControl";
import { Duration, HoverTime } from "./timelineLabels";

export function PreviewTimeline() {
  return (
    <div className="w-full select-none">
      <div className="group/timeline relative w-full">
        <TimelineRoot className="group cursor-crosshair hover:h-1.5">
          <TimelineTrack className="overflow-hidden bg-white/30">
            <TimelineProgress className="bg-white" />
            <Buffered variant="combined" segmentClassName="bg-white/40" />
          </TimelineTrack>
          <TimelineThumb
            className="absolute h-8 w-px rounded-full bg-white opacity-0 transition-opacity duration-300 group-hover/timeline:opacity-100 group-active/timeline:bg-white data-[hovering=true]:opacity-100"
            anchor="hover"
          />
          <TimelineThumb
            className="top-auto! bottom-[calc(100%+16px)] flex h-auto w-fit rounded-md bg-black/70 px-2 py-1 text-xs font-medium opacity-0 shadow-lg backdrop-blur-sm transition-opacity duration-300 group-hover/timeline:opacity-100 data-[hovering=true]:opacity-100"
            anchor="hover"
          >
            <HoverTime />
            <span className="mx-1 text-white/40">/</span>
            <Duration className="text-white/70" />
          </TimelineThumb>
          <TimelineThumb className="bg-transparent focus-visible:bg-white/70" />
        </TimelineRoot>
      </div>
    </div>
  );
}
