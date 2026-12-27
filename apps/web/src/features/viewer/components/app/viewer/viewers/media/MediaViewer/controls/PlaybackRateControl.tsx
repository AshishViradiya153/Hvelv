import { SelectContent } from "@hvelv/ui/components/select";
import {
  PlaybackRateSelectGroup,
  SelectRoot as PlaybackRateSelectRoot,
  PlaybackRateSelectTrigger,
} from "@hvelv/ui/videoPlayer";

export function PlaybackRateControl({
  disabled = false,
}: {
  disabled?: boolean | undefined;
}) {
  if (disabled) {
    return null;
  }

  return (
    <PlaybackRateSelectRoot>
      <PlaybackRateSelectTrigger
        className="border-none bg-transparent px-2 text-white shadow-none transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:ring-white/20 active:scale-[0.97]"
        size="default"
      />
      <SelectContent className="dark:bg-accent min-w-24 backdrop-blur-md">
        <PlaybackRateSelectGroup className="tracking-wider" />
      </SelectContent>
    </PlaybackRateSelectRoot>
  );
}
