"use client";

import { useLingui } from "@lingui/react/macro";

import { Archive, ArchiveRestore, FileUp } from "@hvelv/ui/components/icons";
import { EditIcon } from "@hvelv/ui/components/icons/EditIcon";

import { type DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import { lockIcon, type AdvancedGate } from "@/features/billing";
import { useOrgIdentity } from "@/features/organization";

interface AgreementsRowActionsProps {
  agreement: Agreement;
  ndaGate: AdvancedGate;
  onReplace: (agreement: Agreement) => void;
  onRename: (agreement: Agreement) => void;
  onUnarchive: (agreement: Agreement) => void;
  onArchive: (agreement: Agreement) => void;
}

export function AgreementsRowActionsCell({
  agreement,
  ndaGate,
  onReplace,
  onRename,
  onUnarchive,
  onArchive,
}: AgreementsRowActionsProps) {
  const { t } = useLingui();
  const { can } = useOrgIdentity();
  const canManage = can("admin");
  const canReplace = canManage && can("member");

  return (
    <div className="flex items-center justify-end gap-2">
      <RowActionsMenu
        options={(() => {
          const opts: DropdownOption[] = [];
          opts.push(
            {
              value: "replace",
              label: t`Replace with new upload`,
              icon: lockIcon(ndaGate.locked, <FileUp className="h-4 w-4" />),
              disabled: !ndaGate.dataReady || !canReplace,
            },
            {
              value: "rename",
              label: t`Rename`,
              icon: <EditIcon className="h-4 w-4" />,
            },
            { type: "separator", id: `${agreement.id}-archive` },
          );
          if (agreement.isArchived) {
            opts.push({
              value: "unarchive",
              label: t`Unarchive`,
              icon: <ArchiveRestore className="h-4 w-4" />,
              disabled: !canManage,
            });
          } else {
            opts.push({
              value: "archive",
              label: t`Archive`,
              icon: <Archive className="h-4 w-4" />,
              itemVariant: "destructive",
              disabled: !canManage,
              className:
                "hover:bg-destructive/10 dark:hover:bg-destructive/20 hover:text-destructive",
            });
          }
          return opts;
        })()}
        onAction={(action) => {
          if (!action) return;
          switch (action) {
            case "replace":
              if (canReplace) ndaGate.guard(() => onReplace(agreement));
              break;
            case "rename":
              onRename(agreement);
              break;
            case "unarchive":
              if (canManage) onUnarchive(agreement);
              break;
            case "archive":
              if (canManage) onArchive(agreement);
              break;
            default:
              break;
          }
        }}
      />
    </div>
  );
}
