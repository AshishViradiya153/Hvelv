"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { useLingui } from "@lingui/react/macro";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import type {
  MoveDragPayload,
  MoveFolderTarget,
} from "@hvelv/ui/components/dataTable/contentMoveDnd";

import {
  canDropContentMoveOnFolder,
  isContentMoveEnabled,
} from "@/features/content";
import type { ContentFilter } from "@/lib/constants/content";

import {
  useMoveAcrossSpaces,
  type MoveSpace,
} from "../hooks/useMoveAcrossSpaces";
import { useMoveToFolder } from "../hooks/useMoveToFolder";
import { useFolderTree } from "../tree/Context";

interface MoveDropHandlers {
  canDrop: (payload: MoveDragPayload, target: MoveFolderTarget) => boolean;
  onDrop: (payload: MoveDragPayload, target: MoveFolderTarget) => void;
}

interface MoveToSpaceHandlers {
  canDrop: (payload: MoveDragPayload, toSpace: MoveSpace) => boolean;
  onDrop: (payload: MoveDragPayload, toSpace: MoveSpace) => void;
}

interface MoveScopeState {
  enabled: boolean;
  space: MoveSpace;
  dropHandlers: MoveDropHandlers | null;
  moveToSpaceHandlers: MoveToSpaceHandlers | null;
}

const MoveScopeContext = createContext<MoveScopeState>({
  enabled: false,
  space: "library",
  dropHandlers: null,
  moveToSpaceHandlers: null,
});

interface MoveScopeProps {
  children: ReactNode;
  organizationId: string;
  organizationSlug: string;
  isDataroom: boolean;
  dataroomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  activeFilter: ContentFilter;
  /** Archived rooms disarm drag-and-drop targets entirely. */
  readOnly?: boolean | undefined;
}

export function MoveScope({
  children,
  organizationId,
  organizationSlug,
  isDataroom,
  dataroomId,
  space = "library",
  activeFilter,
  readOnly = false,
}: MoveScopeProps) {
  const { i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const enabled =
    Boolean(organizationId) && !readOnly && isContentMoveEnabled(activeFilter);

  const { handleDrop } = useMoveToFolder({
    organizationId,
    organizationSlug,
    isDataroom,
    dataroomId,
    space,
  });
  const { canDrop: canDropAcrossSpaces, handleDrop: handleDropAcrossSpaces } =
    useMoveAcrossSpaces({
      organizationId,
      organizationSlug,
      space,
    });
  const treeContext = useFolderTree();

  const isDescendantOf = useMemo(() => {
    const treeRef = treeContext?.treeRef;
    if (!treeRef) return undefined;
    return (ancestorId: string, nodeId: string): boolean => {
      const getParent = treeRef.current?.getParentFolderId;
      if (!getParent) return false;
      const seen = new Set<string>();
      let current: string | null | undefined = nodeId;
      while (current && !seen.has(current)) {
        seen.add(current);
        if (current === ancestorId) return true;
        current = getParent(current);
      }
      return false;
    };
  }, [treeContext]);

  const handleDropRef = useRef(handleDrop);
  useEffect(() => {
    handleDropRef.current = handleDrop;
  }, [handleDrop]);

  const handleDropAcrossSpacesRef = useRef(handleDropAcrossSpaces);
  useEffect(() => {
    handleDropAcrossSpacesRef.current = handleDropAcrossSpaces;
  }, [handleDropAcrossSpaces]);

  const dropHandlers = useMemo((): MoveDropHandlers | null => {
    if (!enabled) return null;

    return {
      canDrop: (payload, target) =>
        canDropContentMoveOnFolder(payload, target, tr, isDescendantOf).valid,
      onDrop: (payload, target) => {
        void handleDropRef.current(payload, target);
      },
    };
  }, [enabled, isDescendantOf, tr]);

  const moveToSpaceHandlers = useMemo((): MoveToSpaceHandlers | null => {
    if (!enabled || isDataroom) return null;

    return {
      canDrop: (payload, toSpace) => canDropAcrossSpaces(payload, toSpace),
      onDrop: (payload, toSpace) => {
        void handleDropAcrossSpacesRef.current(payload, toSpace);
      },
    };
  }, [canDropAcrossSpaces, enabled, isDataroom]);

  const value = useMemo(
    () => ({ enabled, space, dropHandlers, moveToSpaceHandlers }),
    [dropHandlers, enabled, moveToSpaceHandlers, space],
  );

  return (
    <MoveScopeContext.Provider value={value}>
      {children}
    </MoveScopeContext.Provider>
  );
}

export function useMoveEnabled(): boolean {
  return useContext(MoveScopeContext).enabled;
}

export function useMoveFolderTarget(folderTarget: MoveFolderTarget) {
  const { enabled, dropHandlers } = useContext(MoveScopeContext);

  return useMemo(() => {
    if (!enabled || !dropHandlers) {
      return {
        enabled: false as const,
        canDrop: undefined,
        onDrop: undefined,
      };
    }

    return {
      enabled: true as const,
      canDrop: dropHandlers.canDrop,
      onDrop: (payload: MoveDragPayload) =>
        dropHandlers.onDrop(payload, folderTarget),
    };
  }, [dropHandlers, enabled, folderTarget]);
}

/** Opposite-space nav item handlers; destination is always that space's root. */
export function useMoveToSpaceTarget(destSpace: MoveSpace) {
  const { enabled, space, moveToSpaceHandlers } = useContext(MoveScopeContext);

  return useMemo(() => {
    if (!enabled || !moveToSpaceHandlers || space === destSpace) {
      return {
        enabled: false as const,
        canDrop: undefined,
        onDrop: undefined,
      };
    }

    return {
      enabled: true as const,
      canDrop: (payload: MoveDragPayload) =>
        moveToSpaceHandlers.canDrop(payload, destSpace),
      onDrop: (payload: MoveDragPayload) =>
        moveToSpaceHandlers.onDrop(payload, destSpace),
    };
  }, [destSpace, enabled, moveToSpaceHandlers, space]);
}
