"use client";

import { defined } from "@/lib/defined";

/** Typed BroadcastChannel for catalog mutations - never full catalogs. */
type CatalogBroadcastEnvelope<
  TMessage extends {
    orgSlug: string;
  },
> =
  | TMessage
  | {
      batch: true;
      orgSlug: string;
      messages: TMessage[];
    };
function isBatch<
  // Ties the narrowed batch to the channel's own message type.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  TMessage extends {
    orgSlug: string;
  },
>(
  data: unknown,
): data is {
  batch: true;
  orgSlug: string;
  messages: TMessage[];
} {
  return (
    data !== null &&
    typeof data === "object" &&
    "batch" in data &&
    (
      data as {
        batch?: unknown;
      }
    ).batch === true &&
    Array.isArray(
      (
        data as {
          messages?: unknown;
        }
      ).messages,
    )
  );
}
export class CatalogBroadcastChannel<
  TMessage extends {
    orgSlug: string;
  },
> {
  private channel: BroadcastChannel | null = null;
  private readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
  private getChannel(): BroadcastChannel | null {
    if (
      typeof window === "undefined" ||
      typeof BroadcastChannel === "undefined"
    ) {
      return null;
    }
    if (!this.channel) {
      this.channel = new BroadcastChannel(this.name);
    }
    return this.channel;
  }
  publish(message: TMessage): void {
    try {
      this.getChannel()?.postMessage(message);
    } catch {
      // A dropped broadcast only delays peer tabs to their next refetch.
    }
  }
  publishMany(messages: TMessage[]): void {
    if (messages.length === 0) return;
    if (messages.length === 1) {
      this.publish(defined(messages[0]));
      return;
    }
    const byOrg = new Map<string, TMessage[]>();
    for (const message of messages) {
      const list = byOrg.get(message.orgSlug) ?? [];
      list.push(message);
      byOrg.set(message.orgSlug, list);
    }
    for (const [orgSlug, group] of byOrg) {
      if (group.length === 1) {
        this.publish(defined(group[0]));
        continue;
      }
      try {
        this.getChannel()?.postMessage({
          batch: true,
          orgSlug,
          messages: group,
        } satisfies CatalogBroadcastEnvelope<TMessage>);
      } catch {
        for (const message of group) this.publish(message);
      }
    }
  }
  /** Listener gets one message or a batch array. */
  subscribe(listener: (message: TMessage | TMessage[]) => void): () => void {
    const channel = this.getChannel();
    if (!channel) return () => {};
    const onMessage = (
      event: MessageEvent<CatalogBroadcastEnvelope<TMessage>>,
    ) => {
      const data: unknown = event.data;
      if (data === null || typeof data !== "object") return;
      if (isBatch<TMessage>(data)) {
        if (typeof data.orgSlug !== "string" || data.messages.length === 0) {
          return;
        }
        const valid = data.messages.filter(
          (message: unknown): message is TMessage =>
            message !== null &&
            typeof message === "object" &&
            "orgSlug" in message &&
            typeof message.orgSlug === "string",
        );
        if (valid.length > 0) listener(valid);
        return;
      }
      if (!("orgSlug" in data) || typeof data.orgSlug !== "string") return;
      listener(data as TMessage);
    };
    channel.addEventListener("message", onMessage);
    return () => channel.removeEventListener("message", onMessage);
  }
}
