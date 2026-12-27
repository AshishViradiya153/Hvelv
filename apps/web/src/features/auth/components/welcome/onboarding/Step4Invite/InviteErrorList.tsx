"use client";

import type { InviteMember } from "./useInviteForm";

export function InviteErrorList({ invites }: { invites: InviteMember[] }) {
  const failures = invites.filter((invite) => invite.status === "error");
  if (failures.length === 0) {
    return null;
  }

  return (
    <div className="space-y-1">
      {failures.map((invite) => (
        <p key={invite.id} className="text-destructive text-sm">
          {invite.email}: {invite.error}
        </p>
      ))}
    </div>
  );
}
