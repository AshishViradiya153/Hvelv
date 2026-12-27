"use client";

import { useLingui } from "@lingui/react/macro";

import {
  TableActionBar,
  TableActionBarAction,
  TableActionBarSelection,
} from "@hvelv/ui/components/dataTable/actionBar";
import { Archive, Tags } from "@hvelv/ui/components/icons";
import type { Table } from "@hvelv/ui/types/dataTable";

import type { Viewer } from "@/features/content/server";

interface ActionBarProps {
  table: Table<Viewer>;
  isArchived: boolean;
  inviteIcon: React.ReactNode;
  onBulkSendInvitation: () => void;
  onBulkAssignTags: () => void;
  onBulkArchive: () => void;
}

export function ActionBar({
  table,
  isArchived,
  inviteIcon,
  onBulkSendInvitation,
  onBulkAssignTags,
  onBulkArchive,
}: ActionBarProps) {
  const { t } = useLingui();

  return (
    <TableActionBar table={table}>
      <TableActionBarSelection table={table} />
      <TableActionBarAction
        variant="outline"
        size="icon"
        tooltip={t`Send invitation`}
        onClick={onBulkSendInvitation}
        icon={inviteIcon}
      />
      <>
        {!isArchived ? (
          <TableActionBarAction
            variant="outline"
            size="icon"
            tooltip={t`Assign tags`}
            onClick={onBulkAssignTags}
            icon={<Tags className="h-4 w-4" />}
          />
        ) : null}
        <TableActionBarAction
          variant="outline-destructive"
          size="icon"
          tooltip={
            isArchived
              ? t`Unarchive selected contacts`
              : t`Archive selected contacts`
          }
          onClick={onBulkArchive}
          icon={<Archive className="h-4 w-4" />}
        />
      </>
    </TableActionBar>
  );
}
