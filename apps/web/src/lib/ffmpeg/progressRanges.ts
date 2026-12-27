export type MediaProgressRanges = {
  download: { start: number; end: number };
  duration: { start: number; end: number } | null;
  transcode: { start: number; end: number } | null;
  faststart: { start: number; end: number } | null;
};

/** Shared progress buckets; transcode supersedes faststart since its output already carries it. */
export function computeMediaProgressRanges(
  needsDuration: boolean,
  shouldTranscode: boolean,
  shouldFaststart = false,
): MediaProgressRanges {
  const needsWork = shouldTranscode || shouldFaststart;

  return {
    download:
      needsDuration && needsWork
        ? { start: 0, end: 10 }
        : { start: 0, end: 20 },
    duration: needsDuration
      ? needsWork
        ? { start: 10, end: 30 }
        : { start: 20, end: 90 }
      : null,
    transcode: shouldTranscode
      ? needsDuration
        ? { start: 30, end: 90 }
        : { start: 10, end: 90 }
      : null,
    faststart:
      shouldFaststart && !shouldTranscode
        ? needsDuration
          ? { start: 30, end: 90 }
          : { start: 10, end: 90 }
        : null,
  };
}
