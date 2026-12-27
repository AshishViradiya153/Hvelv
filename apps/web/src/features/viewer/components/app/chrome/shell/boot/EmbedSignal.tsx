"use client";

import { useEffect } from "react";

/** Embed protocol: viewer→host `{source:"hvelv:embed",type:"ready"|"error",linkId?,reason?}`;
 * host→viewer `{source:"hvelv:embed-host",type:"ping"}` (viewer replies "ready"). No tokens/secrets. */
type EmbedSignalMessage = {
  source: "hvelv:embed";
  type: "ready" | "error";
  linkId?: string | null | undefined;
  reason?: string | undefined;
};

export function EmbedSignal({
  status,
  linkId,
  reason,
}: {
  status: "ready" | "error";
  linkId?: string | null | undefined;
  reason?: string | undefined;
}) {
  useEffect(() => {
    if (typeof window === "undefined" || window.parent === window) return;

    const send = () => {
      const message: EmbedSignalMessage = {
        source: "hvelv:embed",
        type: status,
        linkId: linkId ?? null,
        ...(reason ? { reason } : {}),
      };
      window.parent.postMessage(message, "*");
    };

    send();

    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: unknown; type?: unknown } | null;
      if (
        data &&
        typeof data === "object" &&
        data.source === "hvelv:embed-host" &&
        data.type === "ping"
      ) {
        send();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [status, linkId, reason]);

  return null;
}
