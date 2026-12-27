import { create } from "zustand";

import {
  createPlaybackRateStore,
  type PlaybackRateStore,
} from "../hooks/usePlaybackRate";
import { createPlayerStore, type PlayerStore } from "../hooks/usePlayer";
import { createTimelineStore, type TimelineStore } from "../hooks/useTimeline";
import { createVolumeStore, type VolumeStore } from "../hooks/useVolume";

export type TypeMediaStore = PlaybackRateStore &
  PlayerStore &
  TimelineStore &
  VolumeStore;

export function createMediaStore() {
  return create<TypeMediaStore>()((...etc) => ({
    ...createPlayerStore(...etc),
    ...createVolumeStore(...etc),
    ...createTimelineStore(...etc),
    ...createPlaybackRateStore(...etc),
  }));
}
