"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";

import type { RoomTreeRef } from "@/features/datarooms";

const noopSetTreeInstance: (instance: RoomTreeRef | null) => void = () => {};

export function useAttachTreeInstance(
  setTreeInstance: ((instance: RoomTreeRef | null) => void) | undefined,
) {
  const setterRef = useRef<(instance: RoomTreeRef | null) => void>(
    setTreeInstance ?? noopSetTreeInstance,
  );

  useLayoutEffect(() => {
    setterRef.current = setTreeInstance ?? noopSetTreeInstance;
  }, [setTreeInstance]);

  return useCallback((instance: RoomTreeRef | null) => {
    setterRef.current(instance);
  }, []);
}

interface TreeContextValue {
  treeRef: React.RefObject<RoomTreeRef | null>;
  setTreeInstance: (instance: RoomTreeRef | null) => void;
}

const TreeContext = createContext<TreeContextValue | null>(null);

export function TreeProvider({ children }: { children: ReactNode }) {
  const treeRef = useRef<RoomTreeRef | null>(null);
  const setTreeInstance = useCallback((instance: RoomTreeRef | null) => {
    treeRef.current = instance;
  }, []);
  const contextValue = useMemo(
    () => ({ treeRef, setTreeInstance }),
    [setTreeInstance],
  );

  return (
    <TreeContext.Provider value={contextValue}>{children}</TreeContext.Provider>
  );
}

export function useFolderTree() {
  return useContext(TreeContext);
}
