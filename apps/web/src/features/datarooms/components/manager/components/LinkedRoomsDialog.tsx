"use client";

import { Trans } from "@lingui/react/macro";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@hvelv/ui/components/alertDialog";

import { HoverPrefetchLink as Link } from "@/components/common/HoverPrefetchLink";
import { roomUrlBySlug } from "@/lib/utils";

interface LinkedRoom {
  id: string;
  name: string;
}

interface LinkedRoomsDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  datarooms: LinkedRoom[];
  organizationSlug: string;
}

export function LinkedRoomsDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  datarooms,
  organizationSlug,
}: LinkedRoomsDialogProps) {
  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {datarooms.length > 0 && (
          <div>
            {datarooms.map((dataroom, index) => (
              <Link
                key={dataroom.id}
                href={roomUrlBySlug(organizationSlug, dataroom.id)}
                className="group text-foreground hover:text-foreground flex items-center gap-1.5 text-sm transition-colors"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenChange(false);
                }}
              >
                <span className="text-muted-foreground min-w-[10px] font-medium">
                  {index + 1}.
                </span>
                <span className="underline-offset-3 group-hover:underline group-hover:decoration-dotted">
                  {dataroom.name}
                </span>
              </Link>
            ))}
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => onOpenChange(false)}>
            <Trans>OK</Trans>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
