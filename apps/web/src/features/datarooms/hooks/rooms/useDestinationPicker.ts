"use client";

import { useCallback, useState } from "react";

function isDropdownSentinel(value: string): boolean {
  return value.startsWith("__");
}

export function useDestinationPicker() {
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);

  const resetDestination = useCallback(() => {
    setSelectedFolderId(null);
  }, []);

  const selectDataroom = useCallback(
    (value: string | null | undefined): string => {
      const id = value ?? "";
      if (!id || isDropdownSentinel(id)) {
        setSelectedFolderId(null);
        return "";
      }
      setSelectedFolderId(null);
      return id;
    },
    [],
  );

  return {
    selectedFolderId,
    setSelectedFolderId,
    resetDestination,
    selectDataroom,
  };
}
