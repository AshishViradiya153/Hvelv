import "server-only";

import { and, eq, type DbOrTx } from "@hvelv/db";
import type { NotificationKind } from "@hvelv/db/enums";
import { NotificationPreference } from "@hvelv/db/schema";

import {
  defaultEmailForKind,
  hasEmailChannel,
} from "@/features/notifications/emailKinds";
import { KIND_CATALOG } from "@/features/notifications/shared/kinds.ts";

interface PreferenceRow {
  kind: NotificationKind;
  inApp: boolean;
  email: boolean;
}

/** Partial upsert: only the supplied channels are written. */
export async function setKindPreference(
  tx: DbOrTx,
  input: {
    organizationId: string;
    userId: string;
    kind: NotificationKind;
    inApp?: boolean | undefined;
    email?: boolean | undefined;
  },
): Promise<void> {
  // Kinds with no email channel must never store an email value the UI hides.
  const email =
    input.email !== undefined && hasEmailChannel(input.kind)
      ? input.email
      : undefined;
  await tx
    .insert(NotificationPreference)
    .values({
      organizationId: input.organizationId,
      userId: input.userId,
      kind: input.kind,
      // Insert writes both channels: a DB default must not override the
      // kind's semantic default when only one channel was submitted.
      inApp: input.inApp ?? true,
      email: email ?? defaultEmailForKind(input.kind),
    })
    .onConflictDoUpdate({
      target: [
        NotificationPreference.organizationId,
        NotificationPreference.userId,
        NotificationPreference.kind,
      ],
      set: {
        ...(input.inApp !== undefined ? { inApp: input.inApp } : {}),
        ...(email !== undefined ? { email } : {}),
        updatedAt: new Date(),
      },
    });
}

/** Every email-capable kind gets the same explicit channel value. */
export async function setAllEmailForKinds(
  tx: DbOrTx,
  input: {
    organizationId: string;
    userId: string;
    kinds: readonly NotificationKind[];
    enabled: boolean;
  },
): Promise<void> {
  const kinds = [...new Set(input.kinds)];
  if (kinds.length === 0) return;
  const now = new Date();
  await tx
    .insert(NotificationPreference)
    .values(
      kinds.map((kind) => ({
        organizationId: input.organizationId,
        userId: input.userId,
        kind,
        email: input.enabled,
      })),
    )
    .onConflictDoUpdate({
      target: [
        NotificationPreference.organizationId,
        NotificationPreference.userId,
        NotificationPreference.kind,
      ],
      set: { email: input.enabled, updatedAt: now },
    });
}

async function getPreferences(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
): Promise<PreferenceRow[]> {
  return tx
    .select({
      kind: NotificationPreference.kind,
      inApp: NotificationPreference.inApp,
      email: NotificationPreference.email,
    })
    .from(NotificationPreference)
    .where(
      and(
        eq(NotificationPreference.organizationId, organizationId),
        eq(NotificationPreference.userId, userId),
      ),
    );
}

/** API route and SSR seed must share this shape. */
export interface PreferencesPayload {
  preferences: PreferenceRow[];
  kinds: typeof KIND_CATALOG;
}

export async function getPreferencesPayload(
  tx: DbOrTx,
  organizationId: string,
  userId: string,
): Promise<PreferencesPayload> {
  const preferences = await getPreferences(tx, organizationId, userId);
  return { preferences, kinds: KIND_CATALOG };
}
