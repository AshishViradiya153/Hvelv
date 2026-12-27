"use client";

import * as React from "react";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import {
  ChevronRight,
  Folder,
  Home,
  PanelLeftClose,
} from "@hvelv/ui/components/icons";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { cn } from "@hvelv/ui/lib/utils";

import { groupViewerContentBySection } from "@/features/datarooms";
import type {
  DataroomPreview,
  DataroomPreviewFolder,
} from "@/features/datarooms/server";
import { toggleSetValue } from "@/lib/utils/toggleSetValue";

interface RoomViewerTreeProps {
  previewData: DataroomPreview;
  /** Null = room root (Home). */
  currentFolderId: string | null;
  onNavigate: (folderId: string | null) => void;
  onClose: () => void;
}

function parentById(previewData: DataroomPreview): Map<string, string | null> {
  const map = new Map<string, string | null>();
  for (const folder of previewData.folderTree.root) {
    map.set(folder.id, null);
  }
  for (const children of Object.values(previewData.folderTree.children)) {
    for (const folder of children) {
      map.set(folder.id, folder.parentId);
    }
  }
  return map;
}

function ancestorsOf(
  folderId: string | null,
  parents: Map<string, string | null>,
): string[] {
  const chain: string[] = [];
  let guard = 0;
  let current = folderId;
  while (current && guard++ < 50) {
    chain.push(current);
    current = parents.get(current) ?? null;
  }
  return chain;
}

function FolderNode({
  folder,
  depth,
  childrenOf,
  currentFolderId,
  expanded,
  onToggle,
  onSelect,
}: {
  folder: DataroomPreviewFolder;
  depth: number;
  childrenOf: Map<string, DataroomPreviewFolder[]>;
  currentFolderId: string | null;
  expanded: ReadonlySet<string>;
  onToggle: (folderId: string) => void;
  onSelect: (folderId: string) => void;
}) {
  const { t } = useLingui();
  const children = childrenOf.get(folder.id) ?? [];
  const isOpen = expanded.has(folder.id);
  const isActive = currentFolderId === folder.id;
  const folderName = folder.name;

  return (
    <div>
      <div
        role="treeitem"
        aria-selected={isActive}
        aria-expanded={children.length > 0 ? isOpen : undefined}
        aria-current={isActive ? "true" : undefined}
        className={cn(
          "group flex w-full cursor-pointer items-center gap-1 rounded-md py-1 pr-2 transition-colors",
          "hover:bg-muted/60",
          isActive && "bg-muted font-medium",
        )}
        style={{ paddingLeft: 4 + depth * 16 }}
      >
        {children.length > 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle(folder.id);
            }}
            aria-label={
              isOpen ? t`Collapse ${folderName}` : t`Expand ${folderName}`
            }
            className="text-muted-foreground hover:text-foreground flex size-5 shrink-0 items-center justify-center rounded transition-colors"
          >
            <ChevronRight
              className={cn(
                "h-3.5 w-3.5 transition-transform",
                isOpen && "rotate-90",
              )}
            />
          </button>
        ) : (
          <span className="size-5 shrink-0" aria-hidden />
        )}
        <button
          type="button"
          onClick={() => onSelect(folder.id)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <Folder
            className={cn(
              "h-4 w-4 shrink-0",
              isActive
                ? "text-foreground"
                : "text-muted-foreground group-hover:text-foreground",
            )}
            aria-hidden
          />
          <ScrollText className="min-w-0 flex-1 text-sm">
            {folder.name}
          </ScrollText>
        </button>
      </div>
      {isOpen
        ? children.map((child) => (
            <FolderNode
              key={child.id}
              folder={child}
              depth={depth + 1}
              childrenOf={childrenOf}
              currentFolderId={currentFolderId}
              expanded={expanded}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))
        : null}
    </div>
  );
}

/** Fed by preview data — this tree never fetches. */
export function RoomContentTree({
  previewData,
  currentFolderId,
  onNavigate,
  onClose,
}: RoomViewerTreeProps) {
  const { t } = useLingui();

  const childrenOf = React.useMemo(() => {
    const map = new Map<string, DataroomPreviewFolder[]>();
    for (const [parentId, children] of Object.entries(
      previewData.folderTree.children,
    )) {
      map.set(parentId, [...children]);
    }
    return map;
  }, [previewData]);

  const parents = React.useMemo(() => parentById(previewData), [previewData]);

  const rootGroups = React.useMemo(
    () =>
      groupViewerContentBySection({
        parentId: null,
        sections: previewData.sections,
        folders: previewData.folderTree.root,
        documents: [],
      }).filter((group) => group.folders.length > 0),
    [previewData],
  );

  const [expanded, setExpanded] = React.useState<ReadonlySet<string>>(
    () => new Set(ancestorsOf(currentFolderId, parents)),
  );

  // Entering a folder from anywhere (tree, breadcrumbs, content) reveals
  // its path in the tree without collapsing what the user opened.
  const [prevReveal, setPrevReveal] = React.useState({
    currentFolderId,
    parents,
  });
  if (
    prevReveal.currentFolderId !== currentFolderId ||
    prevReveal.parents !== parents
  ) {
    setPrevReveal({ currentFolderId, parents });
    const chain = ancestorsOf(currentFolderId, parents);
    if (chain.length > 0) {
      setExpanded((prev) => {
        const next = new Set(prev);
        let changed = false;
        for (const id of chain) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }

  const onToggle = React.useCallback((folderId: string) => {
    setExpanded((prev) => {
      return toggleSetValue(prev, folderId);
    });
  }, []);

  const onSelect = React.useCallback(
    (folderId: string | null) => {
      onNavigate(folderId);
      // Overlay mode on small screens: picking a folder dismisses the tree.
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(max-width: 1023.98px)").matches
      ) {
        onClose();
      }
    },
    [onNavigate, onClose],
  );

  const isHomeActive = currentFolderId == null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-2">
        <div
          role="button"
          tabIndex={0}
          onClick={() => onSelect(null)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") {
              return;
            }
            if (e.target instanceof HTMLElement && e.target.closest("button")) {
              return;
            }
            e.preventDefault();
            onSelect(null);
          }}
          aria-current={isHomeActive ? "true" : undefined}
          className={cn(
            "group flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 transition-colors",
            "hover:bg-muted/60",
            isHomeActive && "bg-muted font-medium",
          )}
        >
          <Home
            className={cn(
              "h-4 w-4 shrink-0",
              isHomeActive
                ? "text-foreground"
                : "text-muted-foreground group-hover:text-foreground",
            )}
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate text-left text-sm">{t`Home`}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onClose();
            }}
            icon={<PanelLeftClose className="h-3.5 w-3.5" />}
            aria-label={t`Close folder tree`}
            tooltip={t`Close folder tree`}
            className="size-6 shrink-0"
          />
        </div>
      </div>
      <div
        role="tree"
        aria-label={t`Folder tree`}
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-3"
      >
        {rootGroups.map((group, groupIndex) => (
          <div
            key={group.section?.id ?? `ungrouped-${groupIndex}`}
            className={groupIndex > 0 ? "mt-1" : undefined}
          >
            {group.section ? (
              <p className="text-muted-foreground truncate px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wider">
                {group.section.name}
              </p>
            ) : null}
            {group.folders.map((folder) => (
              <FolderNode
                key={folder.id}
                folder={folder}
                depth={0}
                childrenOf={childrenOf}
                currentFolderId={currentFolderId}
                expanded={expanded}
                onToggle={onToggle}
                onSelect={onSelect}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
