import type { ReactNode } from "react";

export interface Stat {
  id: string;
  label: ReactNode;
  icon: ReactNode;
  value: ReactNode;
}

export function StatsGrid({ items }: { items: Stat[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:gap-x-6 sm:gap-y-4 lg:grid-cols-4 lg:gap-6">
      {items.map((item) => (
        <div key={item.id} className="flex min-w-0 flex-col">
          <span className="text-muted-foreground text-xs">{item.label}</span>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
            {item.icon}
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}
