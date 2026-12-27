"use client";

import { Button } from "@hvelv/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@hvelv/ui/components/empty";
import { Plus, Users } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";

import { useActiveOrganizationId } from "@/features/auth/hooks/useSessionContext";
import {
  useActiveOrganization,
  useMembers,
  useOrganizations,
} from "@/features/organization";
import { useInvitations } from "@/features/sharing";

import { useMessages } from "../hooks/useMessages";
import { StepError } from "../StepError";
import { InviteErrorList } from "./InviteErrorList";
import { InviteRow } from "./InviteRow";
import { InviteStepShell } from "./InviteStepShell";
import { useInviteForm } from "./useInviteForm";

interface Step4InviteProps {
  productPath: "document" | "dataroom";
  onComplete: () => void;
  onSkip: () => void;
}

function Step4InviteForm({
  productPath,
  onComplete,
  onSkip,
}: Pick<Step4InviteProps, "productPath" | "onComplete" | "onSkip">) {
  const {
    invites,
    isInviting,
    addInviteRow,
    removeInvite,
    updateInvite,
    sendAllInvites,
    hasActionableInvites,
    allInvitesSent,
    continueLabel,
    handleContinueClick,
    messages,
  } = useInviteForm({ onComplete });

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-foreground text-3xl font-semibold">
          {messages.inviteTeamTitle}
        </h1>
        <p className="text-muted-foreground text-sm">
          {messages.inviteTeamDescription(productPath)}
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="text-muted-foreground h-4 w-4" />
            <span className="text-foreground text-sm font-medium">
              {messages.teamMembers}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              onClick={addInviteRow}
              variant="outline"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              text={messages.addMember}
            />
          </div>
        </div>

        <div className="relative space-y-3 rounded-md p-0.5">
          {invites.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Users className="h-6 w-6" />
                </EmptyMedia>
                <EmptyTitle>{messages.noMembersAddedYet}</EmptyTitle>
                <EmptyDescription>
                  {messages.addMemberEmptyHint}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null}

          {invites.map((invite) => (
            <InviteRow
              key={invite.id}
              invite={invite}
              onUpdate={updateInvite}
              onRemove={removeInvite}
              messages={messages}
            />
          ))}

          <InviteErrorList invites={invites} />
        </div>
      </div>

      <div className="flex justify-center gap-3">
        <div>
          <Button
            type="button"
            onClick={onSkip}
            variant="ghost"
            className="text-muted-foreground"
            text={messages.skipForNow}
          />
        </div>
        <div>
          <Button
            onClick={allInvitesSent ? handleContinueClick : sendAllInvites}
            loading={isInviting}
            disabled={isInviting || (!allInvitesSent && !hasActionableInvites)}
            text={
              isInviting
                ? messages.sending
                : allInvitesSent
                  ? continueLabel
                  : messages.sendInvitations
            }
          />
        </div>
      </div>
    </div>
  );
}

export function Step4Invite({
  productPath,
  onComplete,
  onSkip,
}: Step4InviteProps) {
  const messages = useMessages();
  const { activeOrganization, isPending: orgIsPending } =
    useActiveOrganization();
  const { data: sessionOrganizationId } = useActiveOrganizationId();
  const { organizations } = useOrganizations();
  const organizationId =
    sessionOrganizationId ?? activeOrganization?.id ?? undefined;
  const orgSlug =
    organizations.find((org) => org.id === organizationId)?.slug ??
    activeOrganization?.slug;

  const {
    isPending: membersPending,
    error: membersError,
    refetch: refetchMembers,
  } = useMembers({
    organizationSlug: orgSlug,
    organizationId,
    enabled: !!(orgSlug || organizationId),
  });

  const {
    isPending: invitationsPending,
    error: invitationsError,
    refetch: refetchInvitations,
  } = useInvitations({
    organizationSlug: orgSlug,
    organizationId,
    enabled: !!(orgSlug || organizationId),
  });

  const hasIdentity = Boolean(orgSlug || organizationId);
  const loadError = hasIdentity
    ? (membersError ?? invitationsError ?? null)
    : null;
  const isLoading =
    orgIsPending ||
    (hasIdentity && !loadError && (membersPending || invitationsPending));

  if (isLoading) {
    return (
      <InviteStepShell productPath={productPath}>
        <div className="flex justify-center">
          <Spinner className="text-muted-foreground h-5 w-5" />
        </div>
      </InviteStepShell>
    );
  }

  if (!hasIdentity) {
    return (
      <InviteStepShell productPath={productPath}>
        <StepError
          message={messages.organizationNotFound}
          className="text-center"
        />
      </InviteStepShell>
    );
  }

  if (loadError) {
    return (
      <InviteStepShell productPath={productPath}>
        <div className="space-y-4">
          <StepError
            message={messages.teamLoadFailed}
            className="text-center"
          />
          <div className="flex justify-center">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                void refetchMembers();
                void refetchInvitations();
              }}
              text={messages.retry}
            />
          </div>
        </div>
      </InviteStepShell>
    );
  }

  return (
    <Step4InviteForm
      key={organizationId ?? "invite"}
      productPath={productPath}
      onComplete={onComplete}
      onSkip={onSkip}
    />
  );
}
