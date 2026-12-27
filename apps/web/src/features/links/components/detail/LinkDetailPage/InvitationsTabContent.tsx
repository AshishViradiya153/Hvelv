"use client";

import type { AdvancedGate } from "@/features/billing";
import type { Link } from "@/features/links/hooks/useLinks";
import { InviteTab } from "@/features/sharing";

interface InvitationsTabContentProps {
  organizationSlug: string;
  organizationId: string;
  organizationName: string;
  link: Link;
  readOnly: boolean;
  advGate: AdvancedGate;
}

export function InvitationsTabContent({
  organizationSlug,
  organizationId,
  organizationName,
  link,
  readOnly,
  advGate,
}: InvitationsTabContentProps) {
  return (
    <InviteTab
      organizationSlug={organizationSlug}
      organizationId={organizationId}
      organizationName={organizationName}
      link={link}
      readOnly={readOnly}
      inviteLocked={advGate.locked}
      guardInvite={(onAllow) => advGate.guard(onAllow, "emailInvites")}
      variant="page"
    />
  );
}
