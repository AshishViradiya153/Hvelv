import "server-only";

import { BlockList, SocketAddress } from "node:net";

import { ipFamilyOf, parseSubnet, type IpFamily } from "@/lib/utils/ipCidr";

// Matching only, via stdlib `net.BlockList` — no hand-rolled subnet math.

type Family = IpFamily;

function socketAddress(value: string): {
  address: SocketAddress;
  family: Family;
} | null {
  const ip = value.trim();
  const family = ipFamilyOf(ip);
  if (family === 0) return null;
  try {
    return {
      address: new SocketAddress({
        address: ip,
        family: family === 6 ? "ipv6" : "ipv4",
      }),
      family,
    };
  } catch {
    return null;
  }
}

function toSubnet(value: string): {
  address: SocketAddress;
  prefix: number;
  family: Family;
} | null {
  const subnet = parseSubnet(value);
  if (!subnet) return null;
  const parsed = socketAddress(subnet.address);
  if (!parsed || parsed.family !== subnet.family) return null;
  return { ...parsed, prefix: subnet.prefix };
}

/** Fail-closed; family is explicit, an untyped check is IPv4-only. */
export function isIpAllowed(
  allowlist: readonly string[],
  clientIp: string | null,
): boolean {
  if (!clientIp) return false;
  const client = socketAddress(clientIp);
  if (!client) return false;
  try {
    const block = new BlockList();
    for (const raw of allowlist) {
      const single = socketAddress(raw);
      if (single) {
        block.addAddress(single.address);
        continue;
      }
      const subnet = toSubnet(raw);
      if (subnet) block.addSubnet(subnet.address, subnet.prefix);
    }
    return block.check(clientIp.trim(), client.family === 6 ? "ipv6" : "ipv4");
  } catch {
    return false;
  }
}
