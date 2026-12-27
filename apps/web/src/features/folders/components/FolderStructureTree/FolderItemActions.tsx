"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Copy, ListPlus, Plus, Trash2 } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

interface FolderItemActionsProps {
  isRoot: boolean;
  isSection?: boolean | undefined;
  onEdit: () => void;
  onAddChild: () => void;
  onAddSection?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
  onCopy: () => void;
}

export function FolderItemActions({
  isRoot,
  isSection = false,
  onEdit,
  onAddChild,
  onAddSection,
  onDelete,
  onCopy,
}: FolderItemActionsProps) {
  const { t } = useLingui();
  return (
    <div className="flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
      {!isRoot && (
        <Button
          size="sm"
          variant="ghost"
          tooltip={isSection ? t`Edit section` : t`Edit folder`}
          onClick={onEdit}
          icon={<EditIcon className="h-3 w-3" />}
          className="h-6 w-6 p-0"
        />
      )}
      <Button
        size="sm"
        variant="ghost"
        tooltip={isRoot || isSection ? t`Add folder` : t`Add subfolder`}
        onClick={onAddChild}
        icon={<Plus className="h-3 w-3" />}
        className="h-6 w-6 p-0"
      />
      {onAddSection && (
        <Button
          size="sm"
          variant="ghost"
          tooltip={t`Add Section`}
          onClick={onAddSection}
          icon={<ListPlus className="h-3 w-3" />}
          className="h-6 w-6 p-0"
        />
      )}
      {onDelete && (
        <Button
          size="sm"
          variant="ghost"
          tooltip={isSection ? t`Delete section` : t`Delete folder`}
          onClick={onDelete}
          icon={<Trash2 className="h-3 w-3" />}
          className="text-destructive hover:text-destructive h-6 w-6 p-0"
        />
      )}
      <Button
        size="sm"
        variant="ghost"
        tooltip={t`Copy folder`}
        onClick={onCopy}
        icon={<Copy className="h-3 w-3" />}
        className="h-6 w-6 p-0"
      />
    </div>
  );
}
