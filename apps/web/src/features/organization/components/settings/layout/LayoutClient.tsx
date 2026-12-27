"use client";

import type { ReactNode } from "react";

import { ScaffoldContainer } from "@/components/layouts";

interface LayoutClientProps {
  children: ReactNode;
}

export function LayoutClient({ children }: LayoutClientProps) {
  return (
    <ScaffoldContainer className="h-full w-full max-w-full p-0!">
      {children}
    </ScaffoldContainer>
  );
}
