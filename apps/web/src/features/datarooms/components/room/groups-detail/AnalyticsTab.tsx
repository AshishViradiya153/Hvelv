"use client";

import { AnalyticsPage } from "@/features/datarooms/components/room/analytics/AnalyticsPage";

interface AnalyticsTabProps {
  groupId: string;
  dataRoomId: string;
  organizationSlug: string;
}

export function AnalyticsTab({
  groupId,
  dataRoomId,
  organizationSlug,
}: AnalyticsTabProps) {
  return (
    <AnalyticsPage
      organizationSlug={organizationSlug}
      dataroomId={dataRoomId}
      groupId={groupId}
    />
  );
}
