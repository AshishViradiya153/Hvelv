"use client";

import { useLingui } from "@lingui/react/macro";

import { Link2, ShieldCheck, Users } from "@hvelv/ui/components/icons";
import { Skeleton } from "@hvelv/ui/components/skeleton";

import { StatsGrid } from "@/components/common/StatsGrid";

export interface GroupsStatsGridProps {
  totalGroups: number;
  totalMembers: number;
  totalLinks: number;
  securityLevel: string;
  canAccessGroups: boolean;
  loading?: boolean | undefined;
}

export function GroupsStatsGrid({
  totalGroups,
  totalMembers,
  totalLinks,
  securityLevel,
  canAccessGroups,
  loading = false,
}: GroupsStatsGridProps) {
  const { t } = useLingui();

  return (
    <StatsGrid
      items={[
        {
          id: "groups",
          label: t`Total Groups`,
          icon: <Users className="text-chart-2 h-4 w-4 shrink-0" />,
          value: loading ? (
            <Skeleton className="h-7 w-10" />
          ) : (
            <span className="text-foreground text-2xl tabular-nums">
              {totalGroups}
            </span>
          ),
        },
        {
          id: "security",
          label: t`Security Level`,
          icon: (
            <ShieldCheck
              className={
                canAccessGroups
                  ? "text-success h-4 w-4 shrink-0"
                  : "text-warning h-4 w-4 shrink-0"
              }
            />
          ),
          value: loading ? (
            <Skeleton className="h-6 w-20" />
          ) : (
            <span className="text-foreground text-lg sm:text-xl">
              {securityLevel}
            </span>
          ),
        },
        {
          id: "members",
          label: t`Total Members`,
          icon: <Users className="text-info h-4 w-4 shrink-0" />,
          value: loading ? (
            <Skeleton className="h-7 w-10" />
          ) : (
            <span className="text-foreground text-2xl tabular-nums">
              {totalMembers}
            </span>
          ),
        },
        {
          id: "links",
          label: t`Total Links`,
          icon: <Link2 className="text-caution h-4 w-4 shrink-0" />,
          value: loading ? (
            <Skeleton className="h-7 w-10" />
          ) : (
            <span className="text-foreground text-2xl tabular-nums">
              {totalLinks}
            </span>
          ),
        },
      ]}
    />
  );
}
