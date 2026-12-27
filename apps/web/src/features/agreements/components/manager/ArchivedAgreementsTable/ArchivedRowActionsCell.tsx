"use client";

import { useRouter } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ArchiveRestore, Eye, Trash2 } from "@hvelv/ui/components/icons";

import { type DropdownOption } from "@/components/common/forms/DropdownSelect";
import { RowActionsMenu } from "@/components/common/forms/RowActionsMenu";
import type { Agreement } from "@/features/agreements/hooks/useAgreements";
import { useOrgIdentity } from "@/features/organization";

interface ArchivedRowActionsProps {
  agreement: Agreement;
  organizationSlug: string;
  onUnarchive: (agreement: Agreement) => void;
  onDelete: (agreement: Agreement) => void;
}

export function ArchivedRowActionsCell({
  agreement,
  organizationSlug,
  onUnarchive,
  onDelete,
}: ArchivedRowActionsProps) {
  const { t } = useLingui();
  const router = useRouter();
  const { can } = useOrgIdentity();
  const canManage = can("admin");

  return (
    <div className="flex items-center justify-end gap-2">
      {canManage ? (
        <Button
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            onUnarchive(agreement);
          }}
          icon={<ArchiveRestore className="h-4 w-4" />}
          text={t`Unarchive`}
        />
      ) : null}
      <RowActionsMenu
        options={
          [
            {
              value: "view",
              label: t`View`,
              icon: <Eye className="h-4 w-4" />,
            },
            { type: "separator", id: `${agreement.id}-s1` },
            {
              value: "unarchive",
              label: t`Unarchive`,
              icon: <ArchiveRestore className="h-4 w-4" />,
              disabled: !canManage,
            },
            {
              value: "delete",
              label: t`Delete`,
              icon: <Trash2 className="h-4 w-4" />,
              disabled: !canManage,
              itemVariant: "destructive",
              className:
                "hover:bg-destructive/10 dark:hover:bg-destructive/20 hover:text-destructive",
            },
          ] satisfies DropdownOption[]
        }
        onAction={(action) => {
          if (!action) return;
          switch (action) {
            case "view":
              if (agreement.document?.id) {
                router.push(
                  `/organization/${organizationSlug}/${agreement.document.id}`,
                );
              }
              break;
            case "unarchive":
              onUnarchive(agreement);
              break;
            case "delete":
              onDelete(agreement);
              break;
            default:
              break;
          }
        }}
      />
    </div>
  );
}
