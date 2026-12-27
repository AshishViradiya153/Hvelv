"use client";

import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useLingui } from "@lingui/react/macro";

import { ScaffoldContainer, ScaffoldSection } from "@/components/layouts";
import { useShell } from "@/features/datarooms/components/room/shell/ShellContext";
import { useOrgIdentity } from "@/features/organization";

const GroupsList = dynamic(() =>
  import("@/features/datarooms/components/room/GroupsList").then((m) => ({
    default: m.GroupsList,
  })),
);

export function GroupsPageClient() {
  return <GroupsContent />;
}

function GroupsContent() {
  const { t } = useLingui();
  const params = useParams();
  const dataroomId = String(params["id"]);
  const { dataroom, organizationSlug, isPending } = useShell();
  const { organizationId: shellOrganizationId } = useOrgIdentity();
  const organizationId = dataroom?.organizationId ?? shellOrganizationId;

  // Once the room query settles, a missing org id is terminal, not loading.
  if (!isPending && !organizationId) {
    return (
      <ScaffoldContainer>
        <ScaffoldSection isFullWidth className="flex flex-col first:pt-6!">
          <div className="text-muted-foreground p-6 text-center text-sm">
            {t`Organization not available.`}
          </div>
        </ScaffoldSection>
      </ScaffoldContainer>
    );
  }

  return (
    <ScaffoldContainer>
      <ScaffoldSection isFullWidth className="flex flex-col first:pt-6!">
        <GroupsList
          organizationSlug={organizationSlug}
          dataRoomId={dataroom?.id ?? dataroomId}
          organizationId={organizationId ?? ""}
          isLoading={isPending}
        />
      </ScaffoldSection>
    </ScaffoldContainer>
  );
}
