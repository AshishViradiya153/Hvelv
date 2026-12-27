/* @license Enterprise */

"use client";

import { useParams } from "next/navigation";

import { ScaffoldContainer, ScaffoldSection } from "@/components/layouts";
import { useShell } from "@/features/datarooms/components/room/shell/ShellContext";

import { AuditLogPage } from "./AuditLogPage";

export function AuditLogRouteClient({
  defaultTab,
}: {
  defaultTab: "viewer" | "all";
}) {
  const params = useParams();
  const dataroomId = String(params["id"]);
  const { dataroom, organizationSlug } = useShell();
  const roomId = dataroom?.id ?? dataroomId;

  return (
    <ScaffoldContainer className="flex min-h-full w-full max-w-full flex-1 flex-col p-0!">
      <ScaffoldSection isFullWidth className="flex flex-1 flex-col py-0!">
        <AuditLogPage
          dataroomId={roomId}
          organizationSlug={organizationSlug}
          defaultTab={defaultTab}
        />
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}
