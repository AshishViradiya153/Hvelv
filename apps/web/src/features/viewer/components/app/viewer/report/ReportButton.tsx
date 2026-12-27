"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { ShieldAlert } from "@hvelv/ui/components/icons";
import { Popover, PopoverTrigger } from "@hvelv/ui/components/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";

import { useOptionalViewerSession } from "@/features/viewer/components/app/chrome/shell/boot/ViewerSessionContext";

const ReportPopover = dynamic(
  () => import("./ReportPopover").then((mod) => mod.ReportPopover),
  { ssr: false },
);

export function ReportHeaderButton() {
  const session = useOptionalViewerSession();
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const [tooltipOpen, setTooltipOpen] = useState(false);

  if (!session || session.isPreview) return null;

  return (
    <Tooltip open={tooltipOpen && !open} onOpenChange={setTooltipOpen}>
      <Popover open={open} onOpenChange={setOpen}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              variant="secondary"
              size="icon"
              icon={<ShieldAlert className="size-4" />}
              aria-label={t`Report`}
            />
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <p>{t`Report this content`}</p>
        </TooltipContent>
        {open ? (
          <ReportPopover session={session} onClose={() => setOpen(false)} />
        ) : null}
      </Popover>
    </Tooltip>
  );
}
