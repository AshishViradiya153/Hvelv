"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { buildSignUpUrl, safeInviteFlag } from "@/features/auth";
import { useOrg } from "@/features/organization/components/OrgProvider";

import { useAcceptInviteModal } from "./AcceptInvitationModal";

type OrgErr = {
  status?: number | undefined;
  info?:
    | {
        invitation?:
          | {
              organization?:
                | { name?: string | undefined; slug?: string | undefined }
                | undefined;
            }
          | undefined;
      }
    | undefined;
};

function asOrgErr(error: unknown): OrgErr | undefined {
  return error as OrgErr | undefined;
}

export function InvitationModalProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <InvitationModalEffects />
      </Suspense>
    </>
  );
}

function InvitationModalEffects() {
  const invite = safeInviteFlag(useSearchParams().get("invite"));
  const { error } = useOrg();
  const is409 = asOrgErr(error)?.status === 409;
  const [conflict, setConflict] = useState(false);

  if (is409 && !conflict) {
    setConflict(true);
  }

  if (!invite && !conflict) return null;
  return <InviteActive invite={invite} />;
}

function InviteActive({ invite }: { invite: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { organization, error, slug } = useOrg();
  const { setOpen, AcceptInvitationModal } = useAcceptInviteModal();

  useEffect(() => {
    if (organization?.userRole) {
      setOpen(false);
      return;
    }

    const err = asOrgErr(error);
    const status = err?.status;

    if (status === 409) {
      const info = err?.info?.invitation?.organization;
      setOpen(true, info?.name, info?.slug || slug);
    } else if (status === 401 && invite) {
      // Preserve the FULL invite query (invitationId + inviteToken + email):
      // rebuilding bare ?invite=1 dropped the token and dead-ended accept.
      const query = searchParams.toString();
      router.replace(
        buildSignUpUrl({
          returnTo: `/organization/${slug}${query ? `?${query}` : "?invite=1"}`,
        }),
      );
    } else if (!error) {
      setOpen(false);
    }
  }, [organization, error, invite, slug, router, setOpen, searchParams]);

  return <AcceptInvitationModal />;
}
