"use client";

/** Determinate top progress bar shown while the next page is building. */
export function LoadBar({
  busy,
  progress,
}: {
  busy: boolean;
  progress: number;
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-9999"
    >
      {busy ? (
        <div key="load-bar" className="relative h-0.5 w-full overflow-hidden">
          <div
            className="dark:bg-primary bg-foreground absolute top-0 left-0 h-full rounded-r-sm shadow-sm transition-all duration-200 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}
