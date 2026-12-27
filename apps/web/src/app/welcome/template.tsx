import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { isNoPlan } from "@hvelv/stripe/catalog";

import { getServerSession } from "@/features/auth/server";
import { isOwner } from "@/features/auth/shared/roles";
import { getOrganizationsForUser } from "@/features/content/server";
import { resolveActiveOrg } from "@/features/organization";
import { resolvePendingInvitePath } from "@/lib/proxy/inviteRedirect";

/** Templates re-run on client navigation, so this gate fires on every visit. */
export default async function WelcomeGate({
  children,
}: {
  children: ReactNode;
}) {
  // x-pathname comes from the proxy. Without it we can't tell which welcome
  // page this is; guessing "/welcome" would self-redirect onboarding forever.
  const pathname = (await headers()).get("x-pathname")?.split("?")[0];

  const session = await getServerSession();
  if (!session?.user) redirect("/log-in");
  if (pathname) {
    const isOnboarding =
      pathname === "/welcome/onboarding" ||
      pathname.startsWith("/welcome/onboarding/");
    if (!isOnboarding) {
      const organizations = await getOrganizationsForUser(session.user.id);
      const target = resolveActiveOrg(
        organizations,
        session.session.activeOrganizationId,
      );
      if (target) {
        if (isOwner(target.role) && isNoPlan(target.subscription)) {
          redirect("/welcome/onboarding");
        }
        redirect(`/organization/${target.slug}`);
      }
      const email = session.user.email;
      if (email) {
        const invite = await resolvePendingInvitePath(email);
        if (invite) redirect(invite);
      }
    }
  }

  return children;
}
