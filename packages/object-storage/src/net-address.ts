/** Browser-safe IP/hostname classification for SSRF checks; assumes WHATWG-normalized input. */

export function normalizeHostname(host: string): string {
  let h = host.toLowerCase().trim();
  if (h.startsWith("[") && h.endsWith("]")) {
    h = h.slice(1, -1);
  }
  return h;
}

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function ipv4ToInt(ip: string): number | null {
  const m = IPV4_RE.exec(ip);
  if (!m) return null;
  const [, o1, o2, o3, o4] = m;
  if (
    o1 === undefined ||
    o2 === undefined ||
    o3 === undefined ||
    o4 === undefined
  ) {
    return null;
  }
  const parts: readonly [number, number, number, number] = [
    Number(o1),
    Number(o2),
    Number(o3),
    Number(o4),
  ];
  if (parts.some((n) => n < 0 || n > 255)) return null;
  return (
    ((parts[0] << 24) >>> 0) +
    ((parts[1] << 16) >>> 0) +
    ((parts[2] << 8) >>> 0) +
    parts[3]
  );
}

function cidrContains(ipInt: number, cidr: readonly [number, number]): boolean {
  const [base, bits] = cidr;
  if (bits === 0) return true;
  const mask = ~((1 << (32 - bits)) - 1) >>> 0;
  return (ipInt & mask) === (base & mask);
}

const HEX_GROUP = /^[0-9a-f]{1,4}$/;
const DOTTED_TAIL = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** Expands an IPv6 literal to its 16 bytes, honouring `::` and a dotted tail. */
function expandIpv6(address: string): number[] | null {
  const compression = address.indexOf("::");
  if (compression !== -1 && address.indexOf("::", compression + 2) !== -1) {
    return null;
  }
  const halves =
    compression === -1
      ? [address, null]
      : [address.slice(0, compression), address.slice(compression + 2)];

  const parseHalf = (half: string, isLast: boolean): number[] | null => {
    if (half === "") return [];
    const bytes: number[] = [];
    const groups = half.split(":");
    for (const [groupIndex, group] of groups.entries()) {
      const isFinalGroup = groupIndex === groups.length - 1;
      // A dotted tail is only legal as the address's final group and covers
      // two groups.
      if (group.includes(".")) {
        if (!isFinalGroup || !isLast) return null;
        const tail = DOTTED_TAIL.exec(group);
        if (!tail) return null;
        const [, t1, t2, t3, t4] = tail;
        if (
          t1 === undefined ||
          t2 === undefined ||
          t3 === undefined ||
          t4 === undefined
        ) {
          return null;
        }
        const octets: readonly [number, number, number, number] = [
          Number(t1),
          Number(t2),
          Number(t3),
          Number(t4),
        ];
        if (octets.some((n) => !Number.isInteger(n) || n > 255)) return null;
        bytes.push(...octets);
        continue;
      }
      if (!HEX_GROUP.test(group)) return null;
      const value = parseInt(group, 16);
      bytes.push((value >> 8) & 255, value & 255);
    }
    return bytes;
  };

  const left = parseHalf(halves[0] ?? "", halves[1] === null);
  if (left === null) return null;
  if (halves[1] === null) return left.length === 16 ? left : null;

  const right = parseHalf(halves[1] ?? "", true);
  if (right === null) return null;
  const zeros = 16 - left.length - right.length;
  // `::` must stand in for at least one zero group.
  if (zeros < 2) return null;
  return [...left, ...new Array<number>(zeros).fill(0), ...right];
}

function bytesToIpv4Int(bytes: readonly number[]): number {
  const [b0, b1, b2, b3] = bytes;
  if (
    b0 === undefined ||
    b1 === undefined ||
    b2 === undefined ||
    b3 === undefined
  ) {
    throw new RangeError("IPv4 address requires exactly 4 bytes");
  }
  return ((b0 << 24) >>> 0) + ((b1 << 16) >>> 0) + ((b2 << 8) >>> 0) + b3;
}

const BLOCKED_IPV4_CIDRS: ReadonlyArray<readonly [number, number]> = [
  [0x00000000, 8], // 0.0.0.0/8 "this network"
  [0x0a000000, 8], // 10.0.0.0/8 RFC1918
  [0x64400000, 10], // 100.64.0.0/10 CGNAT
  [0x7f000000, 8], // 127.0.0.0/8 loopback
  [0xa9fe0000, 16], // 169.254.0.0/16 link-local (incl. AWS metadata 169.254.169.254)
  [0xac100000, 12], // 172.16.0.0/12 RFC1918
  [0xc0000000, 24], // 192.0.0.0/24 IETF protocol assignments
  [0xc0000100, 24], // 192.0.1.0/24 reserved (IETF)
  [0xc0000200, 24], // 192.0.2.0/24 TEST-NET-1
  [0xc01fc400, 24], // 192.31.196.0/24 AS112 anycast
  [0xc034c100, 24], // 192.52.193.0/24 AS112 anycast
  [0xc0586300, 24], // 192.88.99.0/24 deprecated 6to4 anycast
  [0xc0af3000, 24], // 192.175.48.0/24 direct-delegation AS112 service
  [0xc0a80000, 16], // 192.168.0.0/16 RFC1918
  [0xc6120000, 15], // 198.18.0.0/15 benchmarking
  [0xc6336400, 24], // 198.51.100.0/24 TEST-NET-2
  [0xcb007100, 24], // 203.0.113.0/24 TEST-NET-3
  [0xe0000000, 4], // 224.0.0.0/4 multicast
  [0xf0000000, 4], // 240.0.0.0/4 reserved
  [0xffffffff, 32], // 255.255.255.255/32 broadcast
];

/** RFC1918 private ranges that can be relaxed by an explicit operator opt-in. */
const PRIVATE_IPV4_CIDRS: ReadonlyArray<readonly [number, number]> = [
  [0x0a000000, 8], // 10.0.0.0/8
  [0xac100000, 12], // 172.16.0.0/12
  [0xc0a80000, 16], // 192.168.0.0/16
];

/** NAT64/6to4/Teredo can tunnel loopback/link-local inside a global-looking IPv6 — re-check the embedded address. */
const IPV4_EMBEDDING_PREFIXES: ReadonlyArray<{
  prefix: number[];
  skip: number;
}> = [
  { prefix: [0x00, 0x64, 0xff, 0x9b, 0x00, 0x00, 0x00, 0x00], skip: 12 }, // NAT64 well-known /96
  { prefix: [0x00, 0x64, 0xff, 0x9b, 0x00, 0x01], skip: 12 }, // NAT64 local-use /48
  { prefix: [0x20, 0x02], skip: 2 }, // 6to4, IPv4 in the group after the prefix
  { prefix: [0x20, 0x01, 0x00, 0x00], skip: 4 }, // Teredo
];

/** Teredo carries a second, inverted IPv4 (the client) in the last 4 bytes. */
const TEREDO_PREFIX = [0x20, 0x01, 0x00, 0x00] as const;

function startsWith(bytes: number[], prefix: number[]): boolean {
  return prefix.every((byte, index) => bytes[index] === byte);
}

const isBlockedIpv4Int = (int: number): boolean =>
  BLOCKED_IPV4_CIDRS.some((cidr) => cidrContains(int, cidr));

const isPrivateIpv4Int = (int: number): boolean =>
  PRIVATE_IPV4_CIDRS.some((cidr) => cidrContains(int, cidr));

const isBlockedIpv4WithPolicy = (int: number, allowPrivate: boolean): boolean =>
  isBlockedIpv4Int(int) && !(allowPrivate && isPrivateIpv4Int(int));

/** True when any of the listed 4-byte windows holds a blocked IPv4 address. */
function embeddedBlocked(
  bytes: number[],
  offsets: number[],
  allowPrivate: boolean,
): boolean {
  for (const offset of offsets) {
    if (offset + 4 > bytes.length) continue;
    if (
      isBlockedIpv4WithPolicy(
        bytesToIpv4Int(bytes.slice(offset, offset + 4)),
        allowPrivate,
      )
    ) {
      return true;
    }
  }
  return false;
}

/** Any of the listed windows, with every byte inverted (Teredo's client field). */
function embeddedBlockedInverted(
  bytes: number[],
  offsets: number[],
  allowPrivate: boolean,
): boolean {
  for (const offset of offsets) {
    if (offset + 4 > bytes.length) continue;
    const inverted = bytes.slice(offset, offset + 4).map((b) => 255 - b);
    if (isBlockedIpv4WithPolicy(bytesToIpv4Int(inverted), allowPrivate)) {
      return true;
    }
  }
  return false;
}

// Byte-level classification: text-prefix matching missed embedded IPv4,
// including the fully expanded `::ffff:127.0.0.1` this file exists to catch.
function isBlockedIpv6Bytes(bytes: number[], allowPrivate: boolean): boolean {
  const isZero = bytes.every((b) => b === 0);
  if (isZero) return true; // ::
  if (bytes.slice(0, 15).every((b) => b === 0) && bytes[15] === 1) return true; // ::1

  // IPv4-mapped ::ffff:0:0/96 and IPv4-translated ::ffff:0:0:0/96 (RFC 2765).
  if (startsWith(bytes, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff])) {
    return isBlockedIpv4WithPolicy(
      bytesToIpv4Int(bytes.slice(12)),
      allowPrivate,
    );
  }
  if (startsWith(bytes, [0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0, 0])) {
    return isBlockedIpv4WithPolicy(
      bytesToIpv4Int(bytes.slice(12)),
      allowPrivate,
    );
  }
  // IPv4-compatible ::/96 still embeds an IPv4 address.
  if (bytes.slice(0, 12).every((b) => b === 0)) {
    return isBlockedIpv4WithPolicy(
      bytesToIpv4Int(bytes.slice(12)),
      allowPrivate,
    );
  }

  for (const { prefix, skip } of IPV4_EMBEDDING_PREFIXES) {
    if (!startsWith(bytes, prefix)) continue;
    if (prefix[0] === TEREDO_PREFIX[0] && prefix[1] === TEREDO_PREFIX[1]) {
      if (embeddedBlocked(bytes, [4], allowPrivate)) return true;
      if (embeddedBlockedInverted(bytes, [12], allowPrivate)) return true;
    } else if (embeddedBlocked(bytes, [skip], allowPrivate)) {
      return true;
    }
  }

  const [b0, b1] = bytes;
  // Callers pass a fully expanded 16-byte address; anything shorter is
  // malformed — fail closed (blocked) rather than guessing.
  if (b0 === undefined || b1 === undefined) return true;
  // fe80::/10 link-local, stays blocked even when private is relaxed.
  if (b0 === 0xfe && (b1 & 0xc0) === 0x80) return true;
  // fec0::/10 deprecated site-local.
  if (b0 === 0xfe && (b1 & 0xc0) === 0xc0) return true;
  // ff00::/8 multicast.
  if (b0 === 0xff) return true;
  // fc00::/7 unique local - relaxable.
  if (!allowPrivate && (b0 & 0xfe) === 0xfc) return true;
  // 2001:db8::/32 documentation.
  if (
    bytes[0] === 0x20 &&
    bytes[1] === 0x01 &&
    bytes[2] === 0x0d &&
    bytes[3] === 0xb8
  ) {
    return true;
  }
  // 100::/64 discard-only.
  if (bytes[0] === 0x01 && bytes.slice(1, 8).every((b) => b === 0)) return true;

  return false;
}

// Fails closed: an unparsable address-looking string reports blocked, since
// "not blocked" for `0177.0.0.1` would be a total bypass for a raw-string caller.
export function isBlockedIpLiteral(
  host: string,
  options?: { allowPrivate?: boolean | undefined },
): boolean {
  const h = normalizeHostname(host);
  const allowPrivate = options?.allowPrivate ?? false;

  if (h.includes(":")) {
    const bytes = expandIpv6(h);
    if (!bytes) return true;
    return isBlockedIpv6Bytes(bytes, allowPrivate);
  }

  const int = ipv4ToInt(h);
  if (int === null) {
    // Only reachable for a non-address hostname, which callers filter before
    // asking. Anything digit/hex/dot shaped is treated as a blocked address.
    return /^[0-9a-fx.:]+$/i.test(h);
  }
  // Leading zeros are ambiguous: inet_aton-style parsers read 0177 as octal
  // loopback, so the decimal reading alone must not clear the address.
  if (/(^|\.)0\d/.test(h)) return true;
  return isBlockedIpv4WithPolicy(int, allowPrivate);
}

/** Canonical loopback only (127.0.0.0/8, ::1); octal-ambiguous forms never qualify. */
export function isLoopbackAddress(address: string): boolean {
  const a = address.trim().toLowerCase();
  if (a.includes(":")) {
    const bytes = expandIpv6(a);
    return (
      bytes != null &&
      bytes.slice(0, 15).every((b) => b === 0) &&
      bytes[15] === 1
    );
  }
  if (/(^|\.)0\d/.test(a)) return false;
  const int = ipv4ToInt(a);
  return int !== null && int >>> 24 === 127;
}

/** Local/internal hostnames must never be storage endpoints (MinIO dev exception is handled upstream). */
const BLOCKED_HOST_SUFFIXES = [
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "internal",
  "metadata",
  "metadata.google.internal",
] as const;

export function isBlockedHostname(host: string): boolean {
  const h = normalizeHostname(host);
  if (!h) return false;
  // Trailing-dot hostnames bypass suffix checks and are never legitimate.
  if (h.endsWith(".")) return true;
  for (const suffix of BLOCKED_HOST_SUFFIXES) {
    if (h === suffix || h.endsWith(`.${suffix}`)) return true;
  }
  return false;
}
