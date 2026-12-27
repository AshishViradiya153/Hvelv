import type { ReactNode } from "react";

import { Card, CardContent } from "@hvelv/ui/components/card";
import { cn } from "@hvelv/ui/lib/utils";

const shellCls =
  "bg-card text-card-foreground flex h-full min-h-0 w-full flex-col gap-0 rounded-md border py-0 shadow-sm";

const bodyCls = "flex min-h-0 flex-1 flex-col gap-4 overflow-hidden p-4";

type Props = {
  children: ReactNode;
  className?: string | undefined;
  before?: ReactNode | undefined;
};

export function ContentCard({ children, className, before }: Props) {
  return (
    <Card className={cn(shellCls, className)}>
      {before}
      <CardContent className={bodyCls}>{children}</CardContent>
    </Card>
  );
}
