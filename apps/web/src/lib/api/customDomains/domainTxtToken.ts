import "server-only";

import { resolveTxt } from "node:dns/promises";

import { appDigest } from "@/features/auth/server/utils/signing";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

/** Deterministic per-domain ownership token: recomputable for display,
 * stored nowhere, public by design (it lives in DNS TXT records). */
export function deriveDomainTxtToken(domainId: string): string {
  return appDigest("domain-txt:v1", domainId);
}

function domainTxtHost(slug: string): string {
  return `_hvelv.${slug}`;
}

/** True when any TXT record at the host equals the expected token. */
function txtRecordsMatch(records: string[][], expectedToken: string): boolean {
  return records.some((chunks) => secureEqual(chunks.join(""), expectedToken));
}

export async function domainTxtMatches(domain: {
  id: string;
  slug: string;
}): Promise<boolean> {
  try {
    const records = await Promise.race([
      resolveTxt(domainTxtHost(domain.slug)),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("dns timeout")), 3_000),
      ),
    ]);
    return txtRecordsMatch(records, deriveDomainTxtToken(domain.id));
  } catch {
    return false;
  }
}
