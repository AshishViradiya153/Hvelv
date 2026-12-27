"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Plural, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";
import { useDebouncedCallback } from "use-debounce";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Hitbox } from "@hvelv/ui/components/hitbox";
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  ListPlus,
} from "@hvelv/ui/components/icons";
import { InfoIcon } from "@hvelv/ui/components/infoIcon";
import { ScrollText } from "@hvelv/ui/components/scrollText";
import { copyToClipboard } from "@hvelv/ui/lib/utils";

import {
  folderStructureClipboard,
  type FolderNode,
} from "@/features/folders/shared/paths/folderStructure.ts";

import { FolderItemActions } from "./FolderItemActions";
import { FolderItemChildren } from "./FolderItemChildren";
import { FolderNameEditor } from "./FolderNameEditor";

interface FolderItemProps {
  node: FolderNode;
  level: number;
  pathPrefix?: string | undefined;
  onUpdate: (node: FolderNode) => void;
  onDelete?: (() => void) | undefined;
  editable: boolean;
  isNewChild?: boolean | undefined;
  siblingNameCounts?: Map<string, number> | undefined;
}

function countAllFolders(node: FolderNode): number {
  let count = 0;
  for (const child of node.children ?? []) {
    if (child.kind !== "section") count += 1;
    count += countAllFolders(child);
  }
  return count;
}

export const FolderItem = memo(function FolderItem({
  node,
  level,
  pathPrefix,
  onUpdate,
  onDelete,
  editable,
  isNewChild = false,
  siblingNameCounts,
}: FolderItemProps) {
  const { i18n, t } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const [isExpanded, setIsExpanded] = useState(level < 2);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(node.name);
  const [newChildIndex, setNewChildIndex] = useState<number | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const folderName = node.name;
  useEffect(() => {
    if (!isEditing && !isNewChild) setEditValue(node.name);
  }, [node.name, isEditing, isNewChild]);
  useEffect(() => {
    if (!editable && isEditing && !isNewChild) {
      setEditValue(node.name);
      setIsEditing(false);
      setNameError(null);
    }
  }, [editable, isEditing, isNewChild, node.name]);
  useEffect(() => {
    if (!editable && newChildIndex !== null) {
      setNewChildIndex(null);
    }
  }, [editable, newChildIndex]);
  const hasChildren = node.children && node.children.length > 0;
  const isRoot = level === 0;
  const isSection = node.kind === "section";

  const folderCount = useMemo(() => {
    if (!hasChildren) return 0;
    return countAllFolders(node);
  }, [hasChildren, node]);

  const isCurrentlyEditing = isNewChild || isEditing;

  const checkDuplicateName = useCallback(
    (name: string): boolean => {
      if (!siblingNameCounts || siblingNameCounts.size === 0) return false;

      const trimmedLower = name.trim().toLowerCase();
      if (!trimmedLower) return false;

      const count = siblingNameCounts.get(trimmedLower) ?? 0;
      const currentLower = node.name.trim().toLowerCase();

      const allowedCount = currentLower === trimmedLower ? 1 : 0;
      return count > allowedCount;
    },
    [siblingNameCounts, node.name],
  );

  const debouncedValidate = useDebouncedCallback((value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setNameError(
        isSection
          ? t`Section name cannot be empty`
          : t`Folder name cannot be empty`,
      );
    } else if (checkDuplicateName(trimmed)) {
      setNameError(
        isSection
          ? t`A section with this name already exists`
          : t`A folder with this name already exists`,
      );
    } else {
      setNameError(null);
    }
  }, 300);

  useEffect(() => {
    if (isCurrentlyEditing) {
      debouncedValidate(editValue);
    }
  }, [editValue, isCurrentlyEditing, isSection, debouncedValidate]);

  const handleSave = useCallback(() => {
    const trimmedName = editValue.trim();
    if (!trimmedName) {
      setNameError(
        isSection
          ? t`Section name cannot be empty`
          : t`Folder name cannot be empty`,
      );
      return;
    }

    if (checkDuplicateName(trimmedName)) {
      setNameError(
        isSection
          ? t`A section with this name already exists`
          : t`A folder with this name already exists`,
      );
      return;
    }

    setNameError(null);
    onUpdate({ ...node, name: trimmedName });
    setIsEditing(false);
  }, [editValue, node, onUpdate, checkDuplicateName, isSection, t]);

  const handleCancel = useCallback(() => {
    if (isNewChild) {
      onDelete?.();
      return;
    }

    setEditValue(node.name);
    setIsEditing(false);
    setNameError(null);
  }, [isNewChild, onDelete, node.name]);

  const handleUpdateChild = useCallback(
    (index: number, updatedChild: FolderNode) => {
      const newChildren = [...(node.children || [])];
      newChildren[index] = updatedChild;
      onUpdate({ ...node, children: newChildren });
      if (newChildIndex === index) {
        setNewChildIndex(null);
      }
    },
    [node, onUpdate, newChildIndex],
  );

  const handleDeleteChild = useCallback(
    (index: number) => {
      const newChildren = [...(node.children || [])];
      newChildren.splice(index, 1);
      onUpdate({ ...node, children: newChildren });
      setNewChildIndex((prev) => {
        if (prev === null) return null;
        if (prev === index) return null;
        if (prev > index) return prev - 1;
        return prev;
      });
    },
    [node, onUpdate],
  );

  const addChild = useCallback(
    (baseName: string, kind?: "section") => {
      const existingNames = new Set(
        (node.children ?? []).map((child) => child.name.toLowerCase()),
      );
      let name = baseName;
      let counter = 1;
      while (existingNames.has(name.toLowerCase())) {
        name = `${baseName} ${counter}`;
        counter++;
      }

      const newChild: FolderNode = kind ? { name, kind } : { name };
      const newChildren = [...(node.children ?? [])];
      const firstSection =
        isRoot && !kind
          ? newChildren.findIndex((child) => child.kind === "section")
          : -1;
      const newIndex = firstSection >= 0 ? firstSection : newChildren.length;
      newChildren.splice(newIndex, 0, newChild);
      onUpdate({ ...node, children: newChildren });
      setNewChildIndex(newIndex);
      setIsExpanded(true);
    },
    [node, onUpdate, isRoot],
  );

  const handleAddChildClick = useCallback(
    () => addChild(t`New Folder`),
    [addChild, t],
  );
  const handleAddSectionClick = useCallback(
    () => addChild(t`New Section`, "section"),
    [addChild, t],
  );

  const copyNodeToClipboard = useCallback(() => {
    const clipboardText = folderStructureClipboard(node, tr);
    copyToClipboard(
      clipboardText,
      () => toast.success(t`Folder structure copied`),
      (error) => {
        console.warn("Failed to copy folder structure", error);
        toast.error(t`Failed to copy folder structure`);
      },
    );
  }, [node, t, tr]);

  const handleEditValueChange = (value: string) => {
    setEditValue(value);
    if (nameError) {
      setNameError(null);
    }
  };

  return (
    <div className="select-none">
      <div
        className={`group hover:bg-muted/50 flex items-center gap-2 rounded-md px-2 py-1.5 ${
          isSection ? "bg-muted/40 border-border/60 mt-1 border" : ""
        } ${level === 0 || isSection ? "font-semibold" : ""}`}
        style={{ paddingLeft: `${level * 1.5 + 0.5}rem` }}
      >
        {hasChildren && (
          <Hitbox
            size="sm"
            position="all"
            radius="sm"
            onClick={() => setIsExpanded((expanded) => !expanded)}
            className="flex h-5 w-5 cursor-pointer items-center justify-center"
          >
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={
                isExpanded ? t`Collapse ${folderName}` : t`Expand ${folderName}`
              }
              className="flex h-5 w-5 items-center justify-center rounded-sm focus-visible:ring-2 focus-visible:outline-none"
            >
              {isExpanded ? (
                <ChevronDown className="text-muted-foreground h-4 w-4" />
              ) : (
                <ChevronRight className="text-muted-foreground h-4 w-4" />
              )}
            </button>
          </Hitbox>
        )}
        {!hasChildren && <div className="w-5" />}

        {isSection ? (
          <ListPlus className="text-primary h-4 w-4 shrink-0" />
        ) : isExpanded ? (
          <FolderOpen className="text-primary h-4 w-4 shrink-0" />
        ) : (
          <Folder className="text-muted-foreground h-4 w-4 shrink-0" />
        )}

        {isCurrentlyEditing ? (
          <FolderNameEditor
            value={editValue}
            onValueChange={handleEditValueChange}
            onSave={handleSave}
            onCancel={handleCancel}
            nameError={nameError}
          />
        ) : (
          <>
            <div className="flex min-w-0 flex-1 items-center gap-1">
              <span
                className={`text-foreground min-w-0 text-sm ${
                  isSection ? "text-xs tracking-wide uppercase" : ""
                }`}
              >
                <ScrollText>{node.name}</ScrollText>
              </span>
              {node.description && (
                <InfoIcon
                  content={node.description}
                  className="shrink-0"
                  size={12}
                />
              )}
            </div>
            {editable && (
              <FolderItemActions
                isRoot={isRoot}
                isSection={isSection}
                onEdit={() => setIsEditing(true)}
                onAddChild={handleAddChildClick}
                onAddSection={isRoot ? handleAddSectionClick : undefined}
                onDelete={onDelete}
                onCopy={copyNodeToClipboard}
              />
            )}
            {hasChildren && (
              <span className="text-muted-foreground ml-2 text-xs">
                <Plural value={folderCount} one="# folder" other="# folders" />
              </span>
            )}
          </>
        )}
      </div>

      <FolderItemChildren
        node={node}
        level={level}
        pathPrefix={pathPrefix}
        isExpanded={isExpanded}
        onUpdate={handleUpdateChild}
        onDelete={handleDeleteChild}
        editable={editable}
        newChildIndex={newChildIndex}
      />
    </div>
  );
});
