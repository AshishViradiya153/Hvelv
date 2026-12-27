"use client";

import type { AuditViewer } from "@/features/analytics/server";
import type { VerifiedFilter } from "@/features/content";
import { AuditViewersTable } from "@/features/datarooms/components/room/audit-log/AuditViewersTable";

interface ViewersTabProps {
  dataRoomId: string;
  organizationSlug: string;
  groupId: string;
  viewers: AuditViewer[];
  pageCount: number;
  total?: number | undefined;
  selectedViewers?: string[] | undefined;
  selectedTargets?: string[] | undefined;
  verifiedFilter: VerifiedFilter;
  isLoading?: boolean | undefined;
  isFetching?: boolean | undefined;
  error?: unknown;
}

export function ViewersTab({
  dataRoomId,
  organizationSlug,
  groupId,
  viewers,
  pageCount,
  total,
  selectedViewers,
  selectedTargets,
  verifiedFilter,
  isLoading = false,
  isFetching = false,
  error,
}: ViewersTabProps) {
  return (
    <AuditViewersTable
      viewers={viewers}
      pageCount={pageCount}
      total={total}
      selectedViewers={selectedViewers}
      selectedTargets={selectedTargets}
      dataroomId={dataRoomId}
      organizationSlug={organizationSlug}
      groupId={groupId}
      verifiedFilter={verifiedFilter}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
    />
  );
}
