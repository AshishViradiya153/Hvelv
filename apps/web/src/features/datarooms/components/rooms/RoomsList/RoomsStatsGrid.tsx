"use client";

import { useLingui } from "@lingui/react/macro";

import {
  FileText,
  Folder,
  LockerIcon,
  ShieldCheck,
} from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { StatsGrid } from "@/components/common/StatsGrid";

export interface RoomsStatsGridProps {
  totalRooms: number;
  totalDocuments: number;
  totalFolders: number;
  securityLevel: string;
  loading?: boolean | undefined;
}

export function RoomsStatsGrid({
  totalRooms,
  totalDocuments,
  totalFolders,
  securityLevel,
  loading = false,
}: RoomsStatsGridProps) {
  const { t } = useLingui();

  return (
    <StatsGrid
      items={[
        {
          id: "rooms",
          label: t`Total Rooms`,
          icon: <LockerIcon className="text-chart-2 h-4 w-4 shrink-0" />,
          value: loading ? (
            <Skeleton className="h-7 w-12" />
          ) : (
            <span className="text-foreground text-2xl tabular-nums">
              {totalRooms}
            </span>
          ),
        },
        {
          id: "security",
          label: t`Security Level`,
          icon: <ShieldCheck className="text-success h-4 w-4 shrink-0" />,
          value: loading ? (
            <Skeleton className="h-6 w-28" />
          ) : (
            <span className="text-foreground text-lg sm:text-xl">
              {securityLevel}
            </span>
          ),
        },
        {
          id: "documents",
          label: t`Total Files Added`,
          icon: <FileText className="text-info h-4 w-4 shrink-0" />,
          value: loading ? (
            <Skeleton className="h-7 w-12" />
          ) : (
            <span className="text-foreground text-2xl tabular-nums">
              {totalDocuments}
            </span>
          ),
        },
        {
          id: "folders",
          label: t`Total Folders Added`,
          icon: <Folder className="text-caution h-4 w-4 shrink-0" />,
          value: loading ? (
            <Skeleton className="h-7 w-12" />
          ) : (
            <span className="text-foreground text-2xl tabular-nums">
              {totalFolders}
            </span>
          ),
        },
      ]}
    />
  );
}
