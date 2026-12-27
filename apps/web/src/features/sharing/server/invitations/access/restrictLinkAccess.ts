import "server-only";

import { eq, type TxClient } from "@hvelv/db";
import { Link } from "@hvelv/db/schema";

import { revalidateLinks } from "@/features/links/server";
import {
  shouldLockParent,
  syncInviteAllowList,
  type InviteMode,
} from "@/features/sharing/shared/invitations/shared.ts";

export async function lockParentIfNeeded(
  tx: TxClient,
  args: {
    linkId: string;
    emails: string[];
    mode: InviteMode;
    restrictOnly?: boolean | undefined;
    removedEmails?: string[] | undefined;
  },
): Promise<boolean> {
  if (!shouldLockParent(args.mode, args.restrictOnly)) return false;

  const [link] = await tx
    .select({ id: Link.id, allowList: Link.allowList })
    .from(Link)
    .where(eq(Link.id, args.linkId))
    .for("update")
    .limit(1);
  if (!link) return false;

  const allowList = syncInviteAllowList(
    link.allowList ?? [],
    args.emails,
    args.removedEmails,
  );
  if (allowList.length === 0) return false;

  await tx
    .update(Link)
    .set({
      allowList,
      enableAllowList: true,
      emailProtected: true,
      emailAuthenticated: true,
      updatedAt: new Date(),
    })
    .where(eq(Link.id, args.linkId));
  await revalidateLinks(tx, [args.linkId]);

  // Caller must clearLinkAuth() AFTER commit: session invalidation uses a
  // separate connection and would not roll back with this tx.
  return true;
}

/** Clears exact deny entries for re-invited addresses (gate checks
 * deny before invite proof); @domain entries stay untouched. */
export async function stripDeniedInvitees(
  tx: TxClient,
  linkId: string,
  emails: string[],
): Promise<void> {
  if (emails.length === 0) return;
  const [link] = await tx
    .select({
      id: Link.id,
      denyList: Link.denyList,
      enableDenyList: Link.enableDenyList,
    })
    .from(Link)
    .where(eq(Link.id, linkId))
    .limit(1);
  if (!link?.denyList?.length) return;
  const invited = new Set(emails.map((e) => e.trim().toLowerCase()));
  const denyList = link.denyList.filter(
    (entry) => !invited.has(entry.trim().toLowerCase()),
  );
  if (denyList.length === link.denyList.length) return;
  await tx
    .update(Link)
    .set({
      denyList,
      enableDenyList: denyList.length > 0 ? link.enableDenyList : false,
      updatedAt: new Date(),
    })
    .where(eq(Link.id, linkId));
  await revalidateLinks(tx, [linkId]);
}

/** Lock the parent link row for serialization — used for cross-campaign invite dedupe. */
export async function lockParentLink(
  tx: TxClient,
  linkId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ id: Link.id })
    .from(Link)
    .where(eq(Link.id, linkId))
    .for("update")
    .limit(1);
  return Boolean(row);
}
