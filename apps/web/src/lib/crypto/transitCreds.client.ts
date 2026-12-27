import { base64Url } from "@better-auth/utils/base64";

import {
  ENVELOPE_TTL_SEC,
  MAX_CRED_VALUE_BYTES,
  TRANSIT_VERSION,
  type TransitField,
  type TransitHeader,
  type TransitPayload,
} from "@/lib/crypto/transitEnvelope";

function pubSpki(): string {
  const raw = process.env["NEXT_PUBLIC_STORAGE_TRANSIT_PUB_KEY"];
  if (!raw) {
    throw new Error(
      "Storage credential encryption is not configured on this deployment",
    );
  }
  return raw;
}

async function rsaKey(): Promise<CryptoKey> {
  const der = Uint8Array.from(atob(pubSpki()), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey(
    "spki",
    der,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
}

function nonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return base64Url.encode(bytes, { padding: false });
}

/** AES-256-GCM protects the credential; RSA-OAEP wraps only the data key and the header
 * is AAD, so binding cannot be edited. */
async function encEnvelope(
  rsa: CryptoKey,
  field: TransitField,
  value: string,
  organizationId: string,
): Promise<string> {
  if (new TextEncoder().encode(value).length > MAX_CRED_VALUE_BYTES) {
    throw new Error("Storage credential is too long");
  }

  const now = Math.floor(Date.now() / 1000);
  const header: TransitHeader = {
    v: 2,
    k: field,
    o: organizationId,
    u: nonce(),
    t: now,
    x: now + ENVELOPE_TTL_SEC,
  };
  const headerSegment = base64Url.encode(JSON.stringify(header), {
    padding: false,
  });
  const plaintext = new TextEncoder().encode(
    JSON.stringify({ c: value } satisfies TransitPayload),
  );
  const dataKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: new TextEncoder().encode(headerSegment),
      tagLength: 128,
    },
    dataKey,
    plaintext,
  );

  const rawDataKey = await crypto.subtle.exportKey("raw", dataKey);
  const wrappedKey = await crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    rsa,
    rawDataKey,
  );

  return [
    TRANSIT_VERSION,
    headerSegment,
    base64Url.encode(wrappedKey, { padding: false }),
    base64Url.encode(iv, { padding: false }),
    base64Url.encode(ciphertext, { padding: false }),
  ].join(".");
}

/** Each envelope is bound to one `organizationId`, so blobs from other workspaces are rejected. */
export async function encTransitCreds(
  creds: { accessKeyId: string; secretAccessKey: string },
  context: { organizationId: string },
): Promise<{ accessKeyId: string; secretAccessKey: string }> {
  const rsa = await rsaKey();
  const [accessKeyId, secretAccessKey] = await Promise.all([
    encEnvelope(rsa, "accessKeyId", creds.accessKeyId, context.organizationId),
    encEnvelope(
      rsa,
      "secretAccessKey",
      creds.secretAccessKey,
      context.organizationId,
    ),
  ]);
  return { accessKeyId, secretAccessKey };
}
