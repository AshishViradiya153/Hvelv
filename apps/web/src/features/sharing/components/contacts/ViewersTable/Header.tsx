"use client";

import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { FileDown, Users } from "@hvelv/ui/components/icons";

import {
  toYesNoFilter,
  type DateFilterController,
  type ListValueFilter,
  type VerifiedFilter,
} from "@/features/content";

const ExportContactsDialog = dynamic(
  () => import("@/features/content").then((mod) => mod.ExportContactsDialog),
  { ssr: false },
);

interface ViewersTableHeaderProps {
  total: number;
  exportOpen: boolean;
  setExportOpen: (open: boolean) => void;
  exportTimeZone: string;
  verifiedFilter: VerifiedFilter;
  isArchived: boolean;
  search: string | undefined;
  selectedTagIds: string[];
  sort: string | undefined;
  lastActivityFilter: DateFilterController;
  downloadedFilter: ListValueFilter;
  invitedFilter: ListValueFilter;
  internalFilter: ListValueFilter;
  roomFilter: ListValueFilter;
  loadingInviteEmails: boolean;
  inviteIcon: React.ReactNode;
  onEmailFilteredContacts: () => void;
  countSkeleton?: boolean | undefined;
  disabled?: boolean | undefined;
}

export function Header({
  total,
  exportOpen,
  setExportOpen,
  exportTimeZone,
  verifiedFilter,
  isArchived,
  search,
  selectedTagIds,
  sort,
  lastActivityFilter,
  downloadedFilter,
  invitedFilter,
  internalFilter,
  roomFilter,
  loadingInviteEmails,
  inviteIcon,
  onEmailFilteredContacts,
  countSkeleton = false,
  disabled = false,
}: ViewersTableHeaderProps) {
  const { t } = useLingui();

  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <TableSectionHeader
        icon={Users}
        title={t`Contacts`}
        count={total > 0 ? total : undefined}
        countSkeleton={countSkeleton}
        className="mb-0"
      />
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8"
          icon={<FileDown className="size-4" />}
          text={t`Export`}
          disabled={disabled}
          onClick={() => setExportOpen(true)}
        />
        {exportOpen ? (
          <ExportContactsDialog
            rowCount={total}
            onOpenChange={setExportOpen}
            timezone={exportTimeZone}
            verifiedOnly={verifiedFilter.isActive}
            isArchived={isArchived}
            search={search}
            tagIds={selectedTagIds}
            sort={sort}
            fromIso={lastActivityFilter.fromIso}
            toIso={lastActivityFilter.toIso}
            downloadedOnly={downloadedFilter.isActive}
            invited={toYesNoFilter(invitedFilter.value)}
            internal={toYesNoFilter(internalFilter.value)}
            roomId={roomFilter.value}
          />
        ) : null}
        {selectedTagIds.length > 0 && !isArchived ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={loadingInviteEmails}
            disabled={loadingInviteEmails || disabled}
            onClick={() => void onEmailFilteredContacts()}
            icon={inviteIcon}
            text={t`Email tagged contacts`}
          />
        ) : null}
      </div>
    </div>
  );
}
