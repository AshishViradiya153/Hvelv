import "server-only";

import { sql, type TxClient } from "@hvelv/db";
import { LinkInvitationRecipient, Viewer } from "@hvelv/db/schema";

import { chunkArray } from "@/lib/async/mapWithConcurrency";
import type { ObjectDispatchSubject } from "@/lib/webhooks/objectDispatch";

/** Keep multi-row inserts well under the driver's parameter limit. */
const RECIPIENT_INSERT_CHUNK = 500;

async function upsertViewer(
  tx: TxClient,
  organizationId: string,
  email: string,
): Promise<{ id: string; created: boolean }> {
  const now = new Date();
  const [viewer] = await tx
    .insert(Viewer)
    .values({
      organizationId,
      email,
      invitedAt: now,
    })
    .onConflictDoUpdate({
      target: [Viewer.organizationId, Viewer.email],
      set: {
        invitedAt: now,
        isArchived: false,
        updatedAt: now,
      },
    })
    .returning({ id: Viewer.id, created: sql<boolean>`(xmax = 0)` });
  if (!viewer) {
    throw new Error("Failed to upsert viewer");
  }
  return viewer;
}

export async function createRecipient(
  tx: TxClient,
  args: {
    campaignId: string;
    organizationId: string;
    email: string;
  },
): Promise<{
  recipient: typeof LinkInvitationRecipient.$inferSelect | undefined;
  viewerSubject: ObjectDispatchSubject | null;
}> {
  const viewer = await upsertViewer(tx, args.organizationId, args.email);

  const [recipient] = await tx
    .insert(LinkInvitationRecipient)
    .values({
      campaignId: args.campaignId,
      recipientEmail: args.email,
      viewerId: viewer.id,
      childLinkId: null,
      inviteTokenHash: "",
      status: "PENDING",
    })
    .returning();

  // Dispatch building is batched by the caller (one snapshot per campaign).
  const viewerSubject: ObjectDispatchSubject | null = viewer.created
    ? { kind: "viewer", id: viewer.id, email: args.email, name: null }
    : null;

  return { recipient, viewerSubject };
}

/** Batch createRecipient for a campaign's whole wave: one multi-row viewer
 *  upsert, then chunked multi-row recipient inserts (500 recipients went from
 *  ~1000 round trips to a handful). `emails` must be unique. */
export async function createRecipients(
  tx: TxClient,
  args: {
    campaignId: string;
    organizationId: string;
    emails: string[];
  },
): Promise<ObjectDispatchSubject[]> {
  if (args.emails.length === 0) return [];
  const now = new Date();
  const viewers = await tx
    .insert(Viewer)
    .values(
      args.emails.map((email) => ({
        organizationId: args.organizationId,
        email,
        invitedAt: now,
      })),
    )
    .onConflictDoUpdate({
      target: [Viewer.organizationId, Viewer.email],
      set: {
        invitedAt: now,
        isArchived: false,
        updatedAt: now,
      },
    })
    .returning({
      id: Viewer.id,
      email: Viewer.email,
      created: sql<boolean>`(xmax = 0)`,
    });
  const viewerByEmail = new Map(
    viewers.map((viewer) => [viewer.email, viewer]),
  );

  for (const chunk of chunkArray(args.emails, RECIPIENT_INSERT_CHUNK)) {
    await tx.insert(LinkInvitationRecipient).values(
      chunk.map((email) => {
        const viewer = viewerByEmail.get(email);
        if (!viewer) throw new Error("Failed to upsert viewer");
        return {
          campaignId: args.campaignId,
          recipientEmail: email,
          viewerId: viewer.id,
          childLinkId: null,
          inviteTokenHash: "",
          status: "PENDING" as const,
        };
      }),
    );
  }

  // Recipient order drives dispatch order, matching the per-row loop.
  return args.emails.flatMap((email) => {
    const viewer = viewerByEmail.get(email);
    return viewer?.created
      ? [{ kind: "viewer" as const, id: viewer.id, email, name: null }]
      : [];
  });
}
