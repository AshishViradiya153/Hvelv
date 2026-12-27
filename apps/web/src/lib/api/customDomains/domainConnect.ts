import "server-only";

import { createHmac, createSign, randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";

import { getApexDomain } from "@hvelv/shared/lib/registrableDomain";

import { env } from "@/lib/env";
import { secureEqual } from "@/lib/utils/crypto/secureEqual";

const PROVIDER_ID = env.DOMAIN_CONNECT_PROVIDER_ID || "hvelv.io";
const SERVICE_ID = env.DOMAIN_CONNECT_SERVICE_ID || "custom-domain";
const KEY_HOST = env.DOMAIN_CONNECT_KEY_HOST || "_dck1";
const VERCEL_DOMAINCONNECT_HOST = "domainconnect.vercel.com";

function getPrivateKey(): string | null {
  const raw = env.DOMAIN_CONNECT_PRIVATE_KEY;
  if (!raw?.trim()) {
    return null;
  }
  return raw.replace(/\\n/g, "\n");
}

export function isDomainConnectConfigured(): boolean {
  return Boolean(getPrivateKey());
}

type DomainConnectSettings = {
  urlSyncUX?: string | undefined;
};

export async function discoverVercelDomainConnect(
  domain: string,
): Promise<DomainConnectSettings | null> {
  const apex = getApexDomain(domain);
  try {
    const records = await resolveTxt(`_domainconnect.${apex}`);
    const joined = records.map((chunks) => chunks.join("")).join(" ");
    const match = joined
      .match(/domainconnect\.[a-z0-9.-]+/i)?.[0]
      ?.toLowerCase();
    if (!match || match !== VERCEL_DOMAINCONNECT_HOST) {
      return null;
    }

    const res = await fetch(
      `https://${match}/v2/${encodeURIComponent(apex)}/settings`,
      { cache: "no-store", signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) {
      return null;
    }
    const settings = (await res.json()) as DomainConnectSettings;
    return settings.urlSyncUX ? settings : null;
  } catch {
    return null;
  }
}

export async function isDomainConnectOnboarded(): Promise<boolean> {
  const url = `https://vercel.com/api/domain-connect/v2/domainTemplates/providers/${encodeURIComponent(PROVIDER_ID)}/services/${encodeURIComponent(SERVICE_ID)}`;
  try {
    const res = await fetch(url, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function getStateSecret(): string {
  const secret =
    env.DOMAIN_CONNECT_STATE_SECRET ||
    env.DOMAIN_CONNECT_PRIVATE_KEY ||
    env.BETTER_AUTH_SECRET;
  if (!secret) {
    // Fail closed: never sign Domain Connect state with a public fallback.
    throw new Error("Domain Connect state secret is not configured");
  }
  return secret;
}

export function createDomainConnectState(params: {
  domainSlug: string;
  organizationSlug: string;
}): string {
  const payload = {
    d: params.domainSlug,
    o: params.organizationSlug,
    n: randomBytes(16).toString("base64url"),
    exp: Date.now() + 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", getStateSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function parseDomainConnectState(state: string): {
  domainSlug: string;
  organizationSlug: string;
  nonce: string;
  expiresAt: number;
} | null {
  const [body, sig] = state.split(".");
  if (!body || !sig) {
    return null;
  }

  const expected = createHmac("sha256", getStateSecret())
    .update(body)
    .digest("base64url");
  if (!secureEqual(expected, sig)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as {
      d?: string | undefined;
      o?: string | undefined;
      n?: string | undefined;
      exp?: number | undefined;
    };
    if (
      !payload.d ||
      !payload.o ||
      !payload.n ||
      !payload.exp ||
      payload.exp < Date.now()
    ) {
      return null;
    }
    return {
      domainSlug: payload.d,
      organizationSlug: payload.o,
      nonce: payload.n,
      expiresAt: payload.exp,
    };
  } catch {
    return null;
  }
}

export function buildSignedApplyUrl(params: {
  urlSyncUX: string;
  domain: string;
  redirectUri: string;
  state: string;
  host?: string | null | undefined;
  groupId?: string | undefined;
  variables?: Record<string, string> | undefined;
}): string {
  const privateKey = getPrivateKey();
  if (!privateKey) {
    throw new Error("DOMAIN_CONNECT_PRIVATE_KEY is not configured");
  }

  const base = params.urlSyncUX.replace(/\/$/, "");
  const path = `/v2/domainTemplates/providers/${encodeURIComponent(PROVIDER_ID)}/services/${encodeURIComponent(SERVICE_ID)}/apply`;

  const query: Record<string, string> = {
    domain: params.domain,
    redirect_uri: params.redirectUri,
    state: params.state,
  };
  if (params.host) {
    query["host"] = params.host;
  }
  if (params.groupId) {
    query["groupId"] = params.groupId;
  }
  if (params.variables) {
    for (const [key, value] of Object.entries(params.variables)) {
      if (value) {
        query[key] = value;
      }
    }
  }

  const queryString = Object.entries(query)
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`,
    )
    .join("&");

  const signer = createSign("RSA-SHA256");
  signer.update(queryString);
  signer.end();
  const signature = signer.sign(privateKey, "base64");

  return `${base}${path}?${queryString}&sig=${encodeURIComponent(signature)}&key=${encodeURIComponent(KEY_HOST)}`;
}
