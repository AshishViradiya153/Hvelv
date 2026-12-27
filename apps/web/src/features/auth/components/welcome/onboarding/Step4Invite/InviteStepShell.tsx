"use client";

import type { ReactNode } from "react";

import { useMessages } from "../hooks/useMessages";

export function InviteStepShell({
  productPath,
  children,
}: {
  productPath: "document" | "dataroom";
  children?: ReactNode | undefined;
}) {
  const messages = useMessages();
  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-foreground mb-2 text-3xl font-semibold">
          {messages.inviteTeamTitle}
        </h1>
        <p className="text-muted-foreground text-sm">
          {messages.inviteTeamDescription(productPath)}
        </p>
      </div>
      {children}
    </div>
  );
}
