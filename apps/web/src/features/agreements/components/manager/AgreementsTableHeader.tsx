"use client";

import { TableSectionHeader } from "@hvelv/ui/components/dataTable/sectionHeader";
import { Stamp } from "@hvelv/ui/components/icons";

interface AgreementsTableHeaderProps {
  title: React.ReactNode;
  count?: number | undefined;
  actions?: React.ReactNode | undefined;
}

export function AgreementsTableHeader({
  title,
  count,
  actions,
}: AgreementsTableHeaderProps) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <TableSectionHeader
        icon={Stamp}
        title={title}
        count={count}
        className="mb-0"
      />
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
