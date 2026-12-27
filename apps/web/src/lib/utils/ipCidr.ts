import { defined } from "@/lib/defined";

/** Client-safe (no `node:` imports); mirrors `node:net.isIP` except scoped zone IDs. */
export type IpFamily = 4 | 6;
function isIPv4Literal(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(part)) return false;
    if (Number(part) > 255) return false;
  }
  return true;
}
const HEX4 = /^[0-9a-fA-F]{1,4}$/;
function countGroups(
  segments: string[],
  allowDottedTail: boolean,
): number | null {
  let count = 0;
  for (let i = 0; i < segments.length; i++) {
    const segment = defined(segments[i]);
    if (segment.includes(".")) {
      // Embedded IPv4 tail: whole address's last segment, counts as two
      // groups (`1.2.3.4::1` is not an address).
      if (!allowDottedTail || i !== segments.length - 1) return null;
      if (!isIPv4Literal(segment)) return null;
      count += 2;
    } else {
      if (!HEX4.test(segment)) return null;
      count += 1;
    }
  }
  return count;
}
function isIPv6Literal(value: string): boolean {
  if (value.includes("%")) return false;
  const compression = value.indexOf("::");
  if (compression === -1) {
    const segments = value.split(":");
    const count = countGroups(segments, true);
    return count === 8;
  }
  if (value.indexOf("::", compression + 2) !== -1) return false;
  const left = value.slice(0, compression);
  const right = value.slice(compression + 2);
  const leftSegments = left === "" ? [] : left.split(":");
  const rightSegments = right === "" ? [] : right.split(":");
  // A dotted tail is only legal at the very end of the address; with "::"
  // present the address ends in the right half (or at the "::" itself).
  const leftCount = countGroups(leftSegments, false);
  const rightCount = countGroups(rightSegments, true);
  if (leftCount === null || rightCount === null) return false;
  // Compression must stand in for at least one group.
  return leftCount + rightCount < 8;
}
/** `node:net.isIP` equivalent: 4, 6, or 0 (unparseable). */
export function ipFamilyOf(value: string): IpFamily | 0 {
  const ip = value.trim();
  if (isIPv4Literal(ip)) return 4;
  if (isIPv6Literal(ip)) return 6;
  return 0;
}
export interface ParsedSubnet {
  address: string;
  prefix: number;
  family: IpFamily;
}
export function parseSubnet(value: string): ParsedSubnet | null {
  const entry = value.trim();
  const slash = entry.lastIndexOf("/");
  if (slash <= 0 || slash === entry.length - 1) return null;
  const prefixText = entry.slice(slash + 1);
  // Digits only: Number() would also accept "1e1", "0x8", "+8".
  if (!/^\d+$/.test(prefixText)) return null;
  const prefix = Number(prefixText);
  if (!Number.isInteger(prefix)) return null;
  const family = ipFamilyOf(entry.slice(0, slash));
  if (family === 0) return null;
  if (prefix < 0 || prefix > (family === 4 ? 32 : 128)) return null;
  return { address: entry.slice(0, slash).trim(), prefix, family };
}
export function isIpOrCidr(value: string): boolean {
  if (ipFamilyOf(value) !== 0) return true;
  return parseSubnet(value) !== null;
}

export interface IpRange {
  family: IpFamily;
  start: bigint;
  end: bigint;
}

function ipv4ToBigInt(value: string): bigint | null {
  if (!isIPv4Literal(value)) return null;
  let result = 0n;
  for (const part of value.split(".")) {
    result = (result << 8n) | BigInt(Number(part));
  }
  return result;
}

function ipv6Groups(value: string): string[] | null {
  if (!isIPv6Literal(value)) return null;
  const compression = value.indexOf("::");
  const left =
    compression === -1
      ? value.split(":")
      : value.slice(0, compression).split(":").filter(Boolean);
  const right =
    compression === -1
      ? []
      : value
          .slice(compression + 2)
          .split(":")
          .filter(Boolean);

  const expandTail = (groups: string[]): string[] => {
    const last = groups.at(-1);
    if (!last?.includes(".")) return groups;
    const octets = last.split(".").map(Number);
    const high = (defined(octets[0]) << 8) | defined(octets[1]);
    const low = (defined(octets[2]) << 8) | defined(octets[3]);
    return [...groups.slice(0, -1), high.toString(16), low.toString(16)];
  };

  const leftGroups = expandTail(left);
  const rightGroups = expandTail(right);
  const missing = 8 - leftGroups.length - rightGroups.length;
  if (missing < 0) return null;
  return [
    ...leftGroups,
    ...Array.from({ length: missing }, () => "0"),
    ...rightGroups,
  ];
}

function ipv6ToBigInt(value: string): bigint | null {
  const groups = ipv6Groups(value);
  if (!groups) return null;
  let result = 0n;
  for (const group of groups) {
    result = (result << 16n) | BigInt(parseInt(group, 16));
  }
  return result;
}

export function ipRangeOf(value: string): IpRange | null {
  const entry = value.trim();
  const subnet = parseSubnet(entry);
  if (subnet) {
    const base =
      subnet.family === 4
        ? ipv4ToBigInt(subnet.address)
        : ipv6ToBigInt(subnet.address);
    if (base === null) return null;
    const bits = BigInt(subnet.family === 4 ? 32 : 128);
    const hostBits = bits - BigInt(subnet.prefix);
    const all = (1n << bits) - 1n;
    const hostMask = hostBits === 0n ? 0n : (1n << hostBits) - 1n;
    const start = base & (all ^ hostMask);
    return { family: subnet.family, start, end: start | hostMask };
  }

  const family = ipFamilyOf(entry);
  if (family === 0) return null;
  const address = family === 4 ? ipv4ToBigInt(entry) : ipv6ToBigInt(entry);
  if (address === null) return null;
  return { family, start: address, end: address };
}
