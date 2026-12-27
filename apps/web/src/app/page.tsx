import { redirect } from "next/navigation";

import { getServerSession } from "@/features/auth/server";
import { getOrgRefs } from "@/features/content/server";
import { resolveActiveOrg } from "@/features/organization";
import { resolvePendingInvitePath } from "@/lib/proxy/inviteRedirect";

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await getServerSession();
  if (!session?.user) {
    redirect("/log-in");
  }

  const organizations = await getOrgRefs(session.user.id);
  const target = resolveActiveOrg(
    organizations,
    session.session.activeOrganizationId,
  );
  if (target) redirect(`/organization/${target.slug}`);

  // Org-less user: a pending invite wins over /welcome.
  if (session.user.email) {
    const invite = await resolvePendingInvitePath(session.user.email);
    if (invite) redirect(invite);
  }

  redirect("/welcome");
}
