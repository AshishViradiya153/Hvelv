import type { SVGProps } from "react";

import { cn } from "@hvelv/ui/lib/utils";

export function DataroomFolderIcon({
  className,
  ...props
}: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-hidden
      className={cn("shrink-0", className)}
      {...props}
    >
      <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
      <path d="M6.5 13.5h11" strokeWidth="1.5" opacity="0.8" />
      <path d="M6.5 16h8.5" strokeWidth="1.5" opacity="0.55" />
    </svg>
  );
}
