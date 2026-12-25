"use client";

import { cn } from "../../../lib/utils";
import { Music } from "../../icons";
import { Spinner } from "../../spinner";

const EQUALIZER_BARS = [0.95, 0.45, 1, 0.6, 0.85];

export function AudioArtwork({
  playing,
  loading,
}: {
  playing: boolean;
  loading: boolean;
}) {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="flex flex-col items-center gap-5">
        <div
          className={cn(
            "relative flex size-28 items-center justify-center rounded-full border border-white/15 bg-white/10 backdrop-blur-md sm:size-36",
            playing &&
              "shadow-[0_0_80px_rgba(255,255,255,0.12)] ring-1 ring-white/10",
          )}
        >
          {loading ? (
            <Spinner className="size-10 text-white/80 sm:size-12" />
          ) : (
            <Music className="size-12 text-white/80 sm:size-16" />
          )}
        </div>
        <div
          className="flex h-10 items-end gap-1.5"
          aria-hidden="true"
          role="presentation"
        >
          {EQUALIZER_BARS.map((height, index) => (
            <span
              key={index}
              className={cn(
                "w-1.5 origin-bottom rounded-full bg-white/80 transition-all duration-300 ease-out",
                playing ? "animate-equalizer" : "scale-y-[0.35] opacity-60",
              )}
              style={{
                height: `${height * 100}%`,
                animationDelay: `${index * 0.13}s`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
