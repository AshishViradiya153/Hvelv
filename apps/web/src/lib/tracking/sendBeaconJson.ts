/** sendBeacon (text/plain) with keepalive fetch fallback. No AbortSignal. */
export function sendBeaconJson(url: string, data: unknown): boolean {
  const body = JSON.stringify(data);

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.sendBeacon === "function"
  ) {
    try {
      const blob = new Blob([body], { type: "text/plain;charset=UTF-8" });
      if (navigator.sendBeacon(url, blob)) return true;
    } catch (error) {
      console.warn("sendBeacon failed:", error);
    }
  }

  try {
    void fetch(url, {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json" },
      keepalive: true,
    }).catch(() => {});
    // Initiated, not delivered: report false so queue callers keep the
    // event for a confirmed retry instead of dropping it on a guess.
    return false;
  } catch (error) {
    console.warn("keepalive fetch failed:", error);
    return false;
  }
}

export function postAnalyticsJson(
  url: string,
  data: unknown,
  useBeacon = false,
): void {
  if (useBeacon) {
    sendBeaconJson(url, data);
    return;
  }

  // Bounded retry on transient failures (network/5xx): the payload carries
  // a stable eventId, so retries dedupe server-side instead of losing
  // video-segment/link events during a Tinybird outage.
  void (async () => {
    const body = JSON.stringify(data);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(url, {
          method: "POST",
          body,
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          signal: AbortSignal.timeout(5000),
        });
        if (response.ok || (response.status >= 400 && response.status < 500)) {
          return;
        }
      } catch (error) {
        if (attempt === 2 && process.env.NODE_ENV === "development") {
          console.warn("Failed to post analytics:", error);
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  })();
}
