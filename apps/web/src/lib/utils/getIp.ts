import "server-only";

import { BlockList } from "node:net";
import { headers } from "next/headers";
import { ipAddress as getIPAddress } from "@vercel/functions";

import { isVercel } from "@/lib/env/envAccessors";
import { ipFamilyOf, parseSubnet } from "@/lib/utils/ipCidr";

function trustedProxyHeader(): string | null {
  if (isVercel()) return "x-forwarded-for";
  const optedIn = process.env["TRUSTED_PROXY_HEADER"]?.["trim"]();
  return optedIn ? optedIn.toLowerCase() : null;
}

function trustedProxyCidrs(): string[] {
  return (process.env["TRUSTED_PROXY_CIDRS"] ?? "")
    ["split"](",")
    ["map"]((cidr) => cidr.trim())
    ["filter"](Boolean);
}

/** Proxy trust anchors: bare IPs become host routes (/32, /128), typos dropped, /0 refused. */
export function usableTrustedProxyCidrs(): string[] {
  return trustedProxyCidrs().flatMap((entry) => {
    const family = ipFamilyOf(entry);
    if (family !== 0) return [`${entry}/${family === 4 ? 32 : 128}`];
    const subnet = parseSubnet(entry);
    if (!subnet || subnet.prefix === 0) return [];
    return [entry];
  });
}

/** True only when ≥1 configured entry parses as a subnet — a raw length check would count
 * typos ("10.0.0.1/33") and leave the proxy BlockList silently empty (fail-open). */
export function hasUsableTrustedProxyCidrs(): boolean {
  return usableTrustedProxyCidrs().length > 0;
}

export function ipAddressHeaders(): string[] {
  const header = trustedProxyHeader();
  return header ? [header] : [];
}

type TrustedProxies = {
  block: BlockList;
};

let proxies: TrustedProxies | null = null;
let proxiesKey = "";

/** Our proxies, so the chain walk can tell a forwarded address from a client's. */
function trustedProxies(): TrustedProxies {
  const entries = usableTrustedProxyCidrs();
  const key = entries.join(",");
  if (proxies && proxiesKey === key) return proxies;
  const block = new BlockList();
  for (const entry of entries) {
    const subnet = parseSubnet(entry);
    if (!subnet) continue;
    try {
      block.addSubnet(
        subnet.address,
        subnet.prefix,
        subnet.family === 6 ? "ipv6" : "ipv4",
      );
    } catch {
      // An address Node cannot turn into a subnet is not a proxy address.
    }
  }
  proxies = { block };
  proxiesKey = key;
  return proxies;
}

function isTrustedProxyAddress(ip: string): boolean {
  const { block } = trustedProxies();
  try {
    return block.check(ip, ipFamilyOf(ip) === 6 ? "ipv6" : "ipv4");
  } catch {
    return false;
  }
}

/** Walk from the closest hop, stop at the first non-proxy; anything left was client-supplied. */
function readTrustedHeader(
  headers: Headers,
  headerName: string | null,
): string | null {
  if (!headerName) return null;
  // Off Vercel the header is only trustworthy when the operator declared
  // which addresses set it; with no usable CIDRs every hop looks
  // client-supplied and a directly-connecting client can forge its IP.
  if (!isVercel() && !hasUsableTrustedProxyCidrs()) return null;
  const raw = headers.get(headerName);
  if (!raw) return null;
  const hops = raw
    .split(",")
    .map((hop) => hop.trim())
    .filter(Boolean);
  for (const hop of hops.reverse()) {
    // An address that is not an IP is not an address: keeping it would let a
    // caller mint an unlimited number of rate-limit buckets.
    if (ipFamilyOf(hop) === 0) return null;
    if (isTrustedProxyAddress(hop)) continue;
    return hop;
  }
  return null;
}

/** Null when unknown: per-IP callers must handle it, or one client can deny service to all. */
export function getIPFromHeaders(requestHeaders: Headers): string | null {
  if (isVercel()) {
    try {
      const ip = getIPAddress(requestHeaders);
      if (ip && ipFamilyOf(ip) !== 0) return ip;
    } catch {
      // Fall through to the header-based path below.
    }
  }

  const fromProxy = readTrustedHeader(requestHeaders, trustedProxyHeader());
  if (fromProxy) return fromProxy;

  if (isVercel()) {
    const cfIp = requestHeaders.get("cf-connecting-ip")?.trim();
    if (cfIp && ipFamilyOf(cfIp) !== 0) return cfIp;
  }

  return null;
}

export function getIPFromRequest(req: Request): string | null {
  return getIPFromHeaders(req.headers);
}

/** Same resolution, for callers that only have the request headers. */
export const getIP = async (): Promise<string | null> => {
  const headerList = await headers();
  return getIPFromHeaders(headerList);
};
