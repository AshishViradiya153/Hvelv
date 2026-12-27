import "server-only";

import crypto from "node:crypto";
import { base64Url } from "@better-auth/utils/base64";

import {
  CLOCK_SKEW_SEC,
  MAX_CRED_VALUE_BYTES,
  MAX_ENVELOPE_AGE_SEC,
  MAX_ENVELOPE_TTL_SEC,
  parseTransitHeader,
  parseTransitPayload,
  TRANSIT_VERSION,
  type TransitField,
  type TransitHeader,
} from "@/lib/crypto/transitEnvelope";
import { env } from "@/lib/env";

/** Fixed failure messages: raw crypto errors would turn this into a decrypt oracle. */
const ERR_NOT_ENCRYPTED =
  "Storage credentials must be encrypted before sending";
const ERR_UNUSABLE =
  "Storage credentials could not be verified. Reload the page and try again.";

/** Binding comes from the session, never the request body, stopping cross-workspace replay. */
export type TransitBinding = {
  organizationId: string;
};

function privKey(): crypto.KeyObject {
  const raw = env.STORAGE_TRANSIT_PRIV_KEY;
  if (!raw) {
    throw new Error(
      "Missing env: STORAGE_TRANSIT_PRIV_KEY (base64 PKCS#8 DER)",
    );
  }

  const der = Buffer.from(raw, "base64");
  if (der.length === 0) {
    throw new Error(
      "Invalid STORAGE_TRANSIT_PRIV_KEY (empty after base64 decode)",
    );
  }

  return crypto.createPrivateKey({ key: der, format: "der", type: "pkcs8" });
}

/** Copy into a plain `ArrayBuffer`: WebCrypto rejects Node's SharedArrayBuffer-typed Buffer. */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

function rsaUnwrap(wrappedKey: Uint8Array): ArrayBuffer {
  return toArrayBuffer(
    crypto.privateDecrypt(
      {
        key: privKey(),
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha256",
      },
      Buffer.from(wrappedKey),
    ),
  );
}

/** Decode one base64url wire segment; any malformed input is unusable. */
function readSegment(segment: string): Uint8Array<ArrayBuffer> {
  try {
    return base64Url.decode(segment);
  } catch (cause) {
    throw new Error(ERR_UNUSABLE, { cause });
  }
}

function readJson(bytes: Uint8Array | ArrayBuffer): unknown {
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (cause) {
    throw new Error(ERR_UNUSABLE, { cause });
  }
}

function assertCredSize(value: string, field: TransitField): string {
  if (value.length === 0) throw new Error(`${field} is empty`);
  if (Buffer.byteLength(value, "utf8") > MAX_CRED_VALUE_BYTES) {
    throw new Error("Storage credential is too long");
  }
  return value;
}

/** Claim checks run before the RSA unwrap so cheap rejections skip the private-key op. */
function verifyHeader(
  header: TransitHeader,
  field: TransitField,
  binding: TransitBinding,
  nowSec: number,
): void {
  if (header.k !== field) throw new Error(ERR_UNUSABLE);
  if (header.o !== binding.organizationId) throw new Error(ERR_UNUSABLE);
  if (header.x <= nowSec) throw new Error(ERR_UNUSABLE);
  // Tolerate a client clock ahead of the server, never far past it.
  if (header.t > nowSec + CLOCK_SKEW_SEC) throw new Error(ERR_UNUSABLE);
  // Stale envelope dies even if it claims a live window.
  if (header.t < nowSec - MAX_ENVELOPE_AGE_SEC) throw new Error(ERR_UNUSABLE);
  // A forged header cannot ask for a window longer than we ever issue.
  if (header.x - header.t > MAX_ENVELOPE_TTL_SEC) throw new Error(ERR_UNUSABLE);
}

async function decEnvelopeV2(
  payload: string,
  field: TransitField,
  binding: TransitBinding,
): Promise<string> {
  const parts = payload.split(".");
  if (parts.length !== 5 || parts[0] !== TRANSIT_VERSION) {
    throw new Error(ERR_UNUSABLE);
  }
  const [, headerSegment, wrappedKey, iv, ciphertext] = parts as [
    string,
    string,
    string,
    string,
    string,
  ];

  const header = parseTransitHeader(readJson(readSegment(headerSegment)));
  if (!header) throw new Error(ERR_UNUSABLE);
  verifyHeader(header, field, binding, Math.floor(Date.now() / 1000));

  // Unwrap the data key, then let AES-GCM authenticate the header. WebCrypto
  // rejects a tampered tag or additional data, so an edited header fails here.
  let dataKey: crypto.webcrypto.CryptoKey;
  try {
    dataKey = await crypto.webcrypto.subtle.importKey(
      "raw",
      rsaUnwrap(readSegment(wrappedKey)),
      { name: "AES-GCM" },
      false,
      ["decrypt"],
    );
  } catch (cause) {
    throw new Error(ERR_UNUSABLE, { cause });
  }

  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.webcrypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: readSegment(iv),
        // The authenticated header, byte-identical to what the client passed.
        additionalData: new TextEncoder().encode(headerSegment),
        tagLength: 128,
      },
      dataKey,
      readSegment(ciphertext),
    );
  } catch (cause) {
    throw new Error(ERR_UNUSABLE, { cause });
  }

  const credential = parseTransitPayload(readJson(new Uint8Array(plaintext)));
  if (!credential) throw new Error(ERR_UNUSABLE);
  return assertCredSize(credential.c, field);
}

function isBoundEnvelope(value: string): boolean {
  return value.startsWith(`${TRANSIT_VERSION}.`);
}

/** @param binding session-derived organization the envelope was minted for. */
export async function decTransitCreds(
  creds: { accessKeyId: string; secretAccessKey: string },
  binding: TransitBinding,
): Promise<{ accessKeyId: string; secretAccessKey: string }> {
  const hasId = creds.accessKeyId.length > 0;
  const hasSecret = creds.secretAccessKey.length > 0;

  if (!hasId && !hasSecret) {
    return { accessKeyId: "", secretAccessKey: "" };
  }
  if (!hasId || !hasSecret) {
    throw new Error("Both access key and secret key are required");
  }

  const read = async (value: string, field: TransitField): Promise<string> => {
    if (isBoundEnvelope(value)) {
      return decEnvelopeV2(value, field, binding);
    }
    throw new Error(ERR_NOT_ENCRYPTED);
  };

  const [accessKeyId, secretAccessKey] = await Promise.all([
    read(creds.accessKeyId, "accessKeyId"),
    read(creds.secretAccessKey, "secretAccessKey"),
  ]);
  return { accessKeyId, secretAccessKey };
}
