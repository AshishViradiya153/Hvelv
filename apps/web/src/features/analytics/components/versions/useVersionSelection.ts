"use client";

import { useCallback, useMemo, useState } from "react";

import type { DocVersion } from "@/features/content/server";

import { toggleVersionSelection } from "./versionSelection";

/** One hook for every versioned chart: the served primary is active until toggled. */
export function useVersionSelection(versions: DocVersion[]) {
  const defaultVersionNumber = useMemo(() => {
    const primary = versions.find((version) => version.isPrimary);
    if (primary) return primary.versionNumber;
    const [first, ...rest] = versions;
    if (!first) return null;
    return rest.reduce(
      (max, v) => (v.versionNumber > max ? v.versionNumber : max),
      first.versionNumber,
    );
  }, [versions]);

  const [userSelectedVersions, setUserSelectedVersions] = useState<number[]>(
    [],
  );
  const [hasUserInteracted, setHasUserInteracted] = useState(false);

  const effectiveVersionNumbers = useMemo(() => {
    if (userSelectedVersions.length > 0) {
      return userSelectedVersions;
    }
    if (hasUserInteracted) {
      return null;
    }
    return defaultVersionNumber !== null ? [defaultVersionNumber] : null;
  }, [userSelectedVersions, hasUserInteracted, defaultVersionNumber]);

  const sortedVersions = useMemo(() => {
    return versions.toSorted((a, b) => b.versionNumber - a.versionNumber);
  }, [versions]);

  const userSelectedVersionsSet = useMemo(
    () => new Set(userSelectedVersions),
    [userSelectedVersions],
  );

  const handleVersionSelect = useCallback(
    (versionNumber: number) => {
      setUserSelectedVersions((prev) =>
        toggleVersionSelection(
          prev,
          versionNumber,
          defaultVersionNumber,
          hasUserInteracted,
        ),
      );
      setHasUserInteracted(true);
    },
    [defaultVersionNumber, hasUserInteracted],
  );

  return {
    defaultVersionNumber,
    userSelectedVersions,
    hasUserInteracted,
    effectiveVersionNumbers,
    sortedVersions,
    userSelectedVersionsSet,
    handleVersionSelect,
  };
}

export type VersionSelection = ReturnType<typeof useVersionSelection>;
