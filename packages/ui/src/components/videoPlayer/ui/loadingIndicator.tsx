"use client";

import { cn } from "../../../lib/utils";
import { Spinner } from "../../spinner";
import type { MediaStatus } from "../hooks/usePlayer";

export function LoadingIndicator({ status }: { status: MediaStatus }) {
  const isLoading = status === "loading" || status === "buffering";

  return (
    <div
      aria-hidden={!isLoading}
      className={cn(
        "pointer-events-none absolute inset-0 z-20 flex items-center justify-center",
        "transition-opacity duration-300 ease-in-out",
        isLoading ? "opacity-100" : "opacity-0",
      )}
    >
      <div className="flex size-14 items-center justify-center rounded-full bg-black/40 backdrop-blur-[2px] sm:size-16">
        <Spinner className="size-6 text-white/90 sm:size-7" />
      </div>
    </div>
  );
}
