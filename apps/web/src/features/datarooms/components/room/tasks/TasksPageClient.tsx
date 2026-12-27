"use client";

import { useParams } from "next/navigation";

import { ScaffoldContainer, ScaffoldSection } from "@/components/layouts";
import { useShell } from "@/features/datarooms/components/room/shell/ShellContext";
import { useOrgIdentity } from "@/features/organization";

import { TasksClient } from "./TasksClient";

export function TasksPageClient() {
  return <TasksPageContent />;
}

function TasksPageShell({ children }: { children: React.ReactNode }) {
  return (
    <ScaffoldContainer className="flex min-h-full w-full max-w-full flex-1 flex-col p-0!">
      <ScaffoldSection isFullWidth className="flex flex-1 flex-col py-0!">
        {children}
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}

function TasksPageContent() {
  const params = useParams();
  const dataroomId = String(params["id"]);
  const { dataroom, organizationSlug } = useShell();
  const { organizationId: shellOrganizationId } = useOrgIdentity();
  const organizationId = dataroom?.organizationId ?? shellOrganizationId;

  return (
    <TasksPageShell>
      <TasksClient
        organizationSlug={organizationSlug}
        organizationId={organizationId ?? ""}
        dataRoomId={dataroom?.id ?? dataroomId}
      />
    </TasksPageShell>
  );
}
