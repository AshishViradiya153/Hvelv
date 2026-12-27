import { Volume1, Volume2, VolumeX } from "@hvelv/ui/components/icons";
import {
  MediaControlButton,
  MuteControl,
  useMediaStore,
  VolumeProgress,
  VolumeRoot,
  VolumeThumb,
  VolumeTrack,
} from "@hvelv/ui/videoPlayer";

import { useViewerMessages } from "@/features/viewer/components/app/hooks/data/useViewerMessages";

export function VolumeGroupControl() {
  const messages = useViewerMessages();
  const muted = useMediaStore((state) => state.muted);
  const volume = useMediaStore((state) => state.volume);

  const effectiveVolume = muted || volume === 0 ? 0 : volume;
  const VolumeIcon =
    effectiveVolume === 0 ? VolumeX : effectiveVolume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="group/volume me-2 flex min-w-24 items-center gap-1.5 rounded-md pe-3 transition-all duration-300 ease-in-out hover:bg-white/10 focus-visible:bg-white/10 focus-visible:ring-white/20 max-sm:me-0 max-sm:min-w-0 max-sm:gap-0 max-sm:pe-0">
      <MuteControl asChild>
        <MediaControlButton
          tooltip={muted || volume === 0 ? messages.unmute : messages.mute}
          icon={<VolumeIcon className="size-4" />}
        />
      </MuteControl>
      <VolumeRoot
        className="relative h-1 grow cursor-crosshair rounded-md opacity-0 transition-opacity duration-300 ease-in-out group-focus-within/volume:opacity-100 group-hover/volume:opacity-100 max-sm:hidden"
        orientation="horizontal"
      >
        <VolumeTrack className="bg-white/30">
          <VolumeProgress className="bg-white" />
        </VolumeTrack>
        <VolumeThumb className="bg-white" />
      </VolumeRoot>
    </div>
  );
}
