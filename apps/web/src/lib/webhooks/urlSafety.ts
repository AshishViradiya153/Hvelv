import "server-only";

import { isIP } from "node:net";

import {
  isBlockedHostname,
  isBlockedIpLiteral,
  normalizeHostname,
} from "@hvelv/object-storage";

import {
  resolveSafeHostAddresses,
  UnsafeHostError,
  type SafeHostAddress,
} from "@/lib/security/resolveSafeHost";

/** IP/host/DNS checks delegate to the shared `net-address`/`resolveSafeHost` helpers (same as object-storage SSRF). */
function assertSafeIp(address: string): void {
  if (isBlockedIpLiteral(address)) {
    throw new UnsafeHostError(
      "Webhook URL must not target a private or reserved IP",
    );
  }
}

/** True when the URL itself is refused; anything else (DNS) is worth retrying. */
export function isUnsafeUrlError(error: unknown): boolean {
  return error instanceof UnsafeHostError;
}

export function assertUrlSafe(rawUrl: string) {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeHostError("Invalid URL");
  }

  // HTTPS-only unconditionally: payloads carry signed bodies and
  // custom auth headers; plaintext dispatch must never depend on env.
  if (url.protocol !== "https:") {
    throw new UnsafeHostError("Webhook URL must use HTTPS");
  }
  // Port allowlist: default 443 only. Arbitrary ports turn webhooks
  // into a port-scan/admin-service oracle on any public host.
  if (url.port !== "" && url.port !== "443") {
    throw new UnsafeHostError("Webhook URL must use the default HTTPS port");
  }

  const host = normalizeHostname(url.hostname);
  if (url.username || url.password) {
    throw new UnsafeHostError("Webhook URL must not contain credentials");
  }
  if (isBlockedHostname(host)) {
    throw new UnsafeHostError(
      "Webhook URL must not target localhost or internal hosts",
    );
  }

  if (isIP(host) !== 0) {
    assertSafeIp(host);
  }

  return url;
}

export async function assertDispatchUrl(rawUrl: string): Promise<{
  url: URL;
  pinned: Array<{ address: string; family: 4 | 6 }> | null;
}> {
  const url = assertUrlSafe(rawUrl);

  const host = normalizeHostname(url.hostname);

  if (isIP(host) !== 0) {
    assertSafeIp(host);
    return { url, pinned: null };
  }

  // Resolve + validate once and pin dispatch: an attacker-controlled resolver
  // must not rebind between validation and send.
  const addrs = await resolveSafeHostAddresses(host);
  const pinned: Array<{ address: string; family: 4 | 6 }> = addrs.flatMap(
    (a: SafeHostAddress) =>
      isIP(a.address) !== 0
        ? [{ address: a.address, family: a.family as 4 | 6 }]
        : [],
  );

  if (pinned.length === 0) {
    throw new Error("Webhook URL did not resolve to any valid address");
  }

  return { url, pinned };
}
