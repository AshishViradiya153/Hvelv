"use client";

import { useMemo, type ComponentType } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { parseAsStringEnum, useQueryState } from "nuqs";

import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import { usePendingInviteCount } from "@/features/organization/shared/members/invitationsClient.ts";
import { useIncomingInvitesCount } from "@/features/sharing";
import {
  invalidateGlobalUrls,
  invalidateMembersInvites,
} from "@/lib/query/invalidation";

import { toNavigationItems } from "../nav/settingsNav";
import { AddMemberButton } from "./AddMemberButton";
import { useMembersNav } from "./hooks/useMembersNav";
import { InvitationsTable } from "./InvitationsTable";
import { MembersTable } from "./MembersTable";

export interface AddMemberButtonProps {
  organizationId: string;
  organizationSlug: string;
  onSuccess?: (() => void) | undefined;
}

const MEMBERS_TABS = ["members", "pending", "incoming"] as const;

const membersTabParser = parseAsStringEnum([...MEMBERS_TABS]).withDefault(
  "members",
);

export function MembersPageClient({
  organizationSlug,
  addMember: AddMember,
}: {
  organizationSlug: string;
  addMember?: ComponentType<AddMemberButtonProps> | undefined;
}) {
  const { t } = useLingui();
  const [tab] = useQueryState("tab", membersTabParser);

  const {
    organization,
    isPending: orgIsPending,

    can,
  } = useOrg();
  const canManageRoles = can("admin");
  const canInvite = can("admin");
  const canManageRecoveryCode = can("admin");

  const { data: pendingCountData } = usePendingInviteCount(
    organizationSlug,
    !!organization?.slug && canInvite,
    organization?.id,
  );

  const { count: incomingCount, isError: incomingCountError } =
    useIncomingInvitesCount();

  const pendingCount = pendingCountData?.count ?? 0;

  const refresh = () => {
    void invalidateMembersInvites(organizationSlug);
    void invalidateGlobalUrls(`/api/invitations/incoming`);
  };

  const membersNav = useMembersNav({
    slug: organizationSlug,
    canManageMembers: canInvite,
    canManageRoles,
    pendingCount,
    incomingCount,
    incomingCountError,
  });

  const navigationItems = useMemo(
    () => toNavigationItems(membersNav, tab),
    [membersNav, tab],
  );

  if (!orgIsPending && !organization && tab !== "incoming") {
    return (
      <PageLayout
        title={t`Members`}
        subtitle={t`Manage organization members`}
        scaffoldSectionClassName="w-full pt-2 pb-6"
        size="small"
        navigationItems={navigationItems}
      >
        <ScaffoldContainer size="small">
          <div className="text-muted-foreground text-sm">
            <Trans>Organization not found.</Trans>
          </div>
        </ScaffoldContainer>
      </PageLayout>
    );
  }

  const renderContent = () => {
    switch (tab) {
      case "members":
        return (
          <MembersTable
            organizationSlug={organizationSlug}
            organizationId={organization?.id ?? ""}
            onMutate={refresh}
            currentUserRole={organization?.userRole}
            canManageRecoveryCode={canManageRecoveryCode}
          />
        );

      case "pending":
        if (!canInvite) {
          return null;
        }
        return (
          <InvitationsTable
            organizationSlug={organizationSlug}
            organizationId={organization?.id ?? ""}
            onMutate={refresh}
          />
        );

      case "incoming":
        return (
          <InvitationsTable
            organizationSlug={organizationSlug}
            organizationId={organization?.id}
            onMutate={refresh}
            isIncoming
          />
        );

      default:
        return null;
    }
  };

  return (
    <PageLayout
      title={t`Members`}
      subtitle={t`Manage organization members`}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      navigationItems={navigationItems}
      primaryActions={
        canInvite && tab === "members" ? (
          AddMember ? (
            <AddMember
              organizationId={organization?.id ?? ""}
              organizationSlug={organizationSlug}
              onSuccess={() => refresh()}
            />
          ) : (
            <AddMemberButton
              organizationId={organization?.id ?? ""}
              organizationSlug={organizationSlug}
              onSuccess={() => refresh()}
            />
          )
        ) : undefined
      }
    >
      <ScaffoldContainer size="small">{renderContent()}</ScaffoldContainer>
    </PageLayout>
  );
}
