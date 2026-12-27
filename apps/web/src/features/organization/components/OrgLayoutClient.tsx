"use client";

import type { ReactNode } from "react";

import { DownloadDock, DownloadProvider } from "@/features/viewer";

import { OrgAccessGate } from "./OrgAccessGate";
import { OrgProvider } from "./OrgProvider";
import { InvitationModalProvider } from "./providers/InvitationModalProvider";
import { OrganizationSyncProvider } from "./providers/OrganizationSyncProvider";

export function OrgLayoutClient({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  return (
    <OrgProvider slug={slug}>
      <InvitationModalProvider>
        <OrgAccessGate>
          <OrganizationSyncProvider>
            <DownloadProvider>
              {children}
              <DownloadDock />
            </DownloadProvider>
          </OrganizationSyncProvider>
        </OrgAccessGate>
      </InvitationModalProvider>
    </OrgProvider>
  );
}
