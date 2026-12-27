import "server-only";

import { waitUntil } from "@vercel/functions";

import { sendBillingMails } from "@/features/billing/server/mail";
import { loadMailCtx } from "@/features/billing/server/mail/context";
import type { MailEvent } from "@/features/billing/server/mail/transitions";

function queueMails(
  organizationId: string,
  events: MailEvent[],
  anchor?: string | null,
): Promise<boolean> {
  if (events.length === 0) return Promise.resolve(false);

  const sending = (async () => {
    const ctx = await loadMailCtx(organizationId);
    if (!ctx) {
      console.warn(
        JSON.stringify({
          event: "billing.mail.no_context",
          organizationId,
          events,
        }),
      );
      return false;
    }
    return sendBillingMails(ctx, events, anchor);
  })().catch((error: unknown) => {
    console.error(
      JSON.stringify({
        event: "billing.mail.dropped",
        organizationId,
        events,
        errorClass: error instanceof Error ? error.name : "unknown",
      }),
    );
    return false;
  });
  waitUntil(sending);
  return sending;
}

/** The one mail+notify path for billing transitions; dynamic imports avoid a billing↔notifications cycle. */
export async function emitBillingChanges(
  organizationId: string,
  events: MailEvent[],
  opts?: {
    anchor?: string | null | undefined;
    dedupeMode?: "exact" | "suffix" | undefined;
    notify?: boolean | undefined;
    label?: string | undefined;
  },
): Promise<{ notified: boolean; mailed: boolean }> {
  if (events.length === 0) return { notified: false, mailed: false };
  const anchor = opts?.anchor ?? undefined;
  let notified = false;
  if (opts?.notify !== false) {
    const { emit, notifySubscriptionChanged } =
      await import("@/features/notifications/server");
    notified = await emit(opts?.label ?? "subscription:changed", async () => {
      await Promise.all(
        events.map((event) =>
          notifySubscriptionChanged(
            organizationId,
            event,
            anchor
              ? opts?.dedupeMode === "suffix"
                ? `subscription:changed:${organizationId}:${anchor}:${event}`
                : anchor
              : undefined,
          ),
        ),
      );
    });
  }
  const mailed = await queueMails(organizationId, events, anchor);
  return { notified, mailed };
}
