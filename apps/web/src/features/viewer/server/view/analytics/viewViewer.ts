import "server-only";

import { waitUntil } from "@vercel/functions";

import { db, eq, exists, sql } from "@hvelv/db";
import { User, Viewer } from "@hvelv/db/schema";
import { canonicalEmail as normalizeAddress } from "@hvelv/shared/lib/recipientEmails";

import type { Session } from "@/features/auth";
import { sameEmail } from "@/features/viewer/server/view/auth/email/authEmail";
import { andAll } from "@/lib/db/sqlPredicates";
import { emitViewerCreated } from "@/lib/webhooks/emitOperations";

type ViewViewer = {
  id: string;
  email: string;
  verified: boolean;
};
type ViewViewerInput = {
  organizationId: string;
  email: string;
  verified: boolean;
  session: Session | null;
  sessionViewerId?: string | null | undefined;
  documentId?: string | null | undefined;
};
export type ViewerView = {
  viewer: ViewViewer | null;
  email: string;
  isInternal: boolean;
  verified: boolean;
};

export async function resolveViewViewer(
  input: ViewViewerInput,
): Promise<ViewerView> {
  const { organizationId, verified, sessionViewerId, documentId } = input;
  // Invitations store addresses lowercased, and the (organizationId, email)
  // key is case-sensitive: a raw address would open a second viewer row.
  const email = normalizeAddress(input.email);
  // Session email ownership is not an org-scoped fact: a signed-in user from
  // another organization must not become "internal" in this link's org.
  const memberPromise = db.query.Member.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          exists(
            db
              .select({ one: sql`1` })
              .from(User)
              .where(andAll(eq(User.id, t.userId), eq(User.email, email))),
          ),
        ),
    },
  });

  // Keep the viewer's stored casing when this session already owns the address;
  // otherwise a case-only difference would create a second row.
  const [sessionViewer, member] = await Promise.all([
    sessionViewerId
      ? db.query.Viewer.findFirst({
          columns: { email: true },
          where: { id: sessionViewerId },
        })
      : Promise.resolve(null),
    memberPromise,
  ]);
  const canonicalEmail =
    sessionViewer && sameEmail(sessionViewer.email, email)
      ? sessionViewer.email
      : email;
  const isInternal = Boolean(member);

  // Single atomic upsert: concurrent first visits from the same address must
  // not make one of them a 500 on the unique (organizationId, email) index.
  const [viewer] = await db
    .insert(Viewer)
    .values({
      email: canonicalEmail,
      verified,
      organizationId,
      isInternal,
    })
    .onConflictDoUpdate({
      target: [Viewer.organizationId, Viewer.email],
      set: {
        // A proof can only add trust; isInternal is a monotonic fact.
        verified: sql`${Viewer.verified} OR ${verified}`,
        isInternal: sql`${Viewer.isInternal} OR ${isInternal}`,
        updatedAt: new Date(),
      },
    })
    .returning({
      id: Viewer.id,
      email: Viewer.email,
      verified: Viewer.verified,
      created: sql<boolean>`(xmax = 0)`,
    });

  if (viewer?.created) {
    waitUntil(
      emitViewerCreated({
        tx: db,
        organizationId,
        viewer: { id: viewer.id, email: viewer.email, name: null },
        documentId,
      }).catch((error: unknown) => {
        console.error("Failed to emit viewer created:", error);
      }),
    );
  }

  return {
    viewer: viewer
      ? { id: viewer.id, email: viewer.email, verified: viewer.verified }
      : null,
    email: viewer?.email ?? canonicalEmail,
    isInternal,
    verified,
  };
}
