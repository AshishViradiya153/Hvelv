"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import type useRoom from "@/features/datarooms/hooks/rooms/useRoom";
import type { DataroomWire } from "@/features/datarooms/server/preview/serializeDataroom";

type RoomRefetch = ReturnType<typeof useRoom>["refetch"];

interface ShellContextValue {
  dataroom: DataroomWire | undefined;
  organizationSlug: string;
  refetch: RoomRefetch;
  isPending: boolean;
}

const ShellContext = createContext<ShellContextValue | null>(null);

export function ShellProvider({
  dataroom,
  organizationSlug,
  refetch,
  isPending,
  children,
}: ShellContextValue & { children: ReactNode }) {
  const value = useMemo(
    () => ({ dataroom, organizationSlug, refetch, isPending }),
    [dataroom, organizationSlug, refetch, isPending],
  );

  return (
    <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
  );
}

export function useShell() {
  const value = useContext(ShellContext);
  if (!value) {
    throw new Error("useShell must be used within ShellProvider");
  }
  return value;
}

export function useRoomReadOnly() {
  const value = useContext(ShellContext);
  if (!value) {
    throw new Error("useRoomReadOnly must be used within ShellProvider");
  }
  return value.dataroom?.isArchived ?? false;
}

export function useOptionalRoomReadOnly() {
  const value = useContext(ShellContext);
  return value?.dataroom?.isArchived ?? false;
}
