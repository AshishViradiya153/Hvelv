export const VERIFY_CODE = `// Hvelv signs webhooks per the Standard Webhooks spec (https://www.standardwebhooks.com),
// so the official library verifies them:  npm install standardwebhooks
// The dependency-free version below does the same thing.
import crypto from "node:crypto";

const TOLERANCE_SECONDS = 5 * 60;

// Delivery ids we already handled. Retries reuse webhook-id, so this makes a retry a no-op.
// Use Redis (or your database) in production - this Map is per process.
const seen = new Map();

function keyFor(secret) {
  // The key is the base64-decoded part after "whsec_".
  return Buffer.from(secret.replace(/^whsec_/, ""), "base64");
}

function safeEqual(a, b) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

// secrets: [currentSecret] - add the previous secret for 24h after a rotation.
// rawBody: the exact request body string (NOT re-JSON-stringified).
export function verifyHvelvWebhook(headers, rawBody, secrets) {
  const id = headers["webhook-id"];
  const timestamp = headers["webhook-timestamp"];
  const signature = headers["webhook-signature"];
  if (!id || !timestamp || !signature) return { ok: false, reason: "missing_headers" };

  if (!/^\\d+$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) {
    return { ok: false, reason: "stale_timestamp" };
  }

  const signed = \`\${id}.\${timestamp}.\${rawBody}\`;
  const expected = secrets.map(
    (secret) => "v1," + crypto.createHmac("sha256", keyFor(secret)).update(signed).digest("base64"),
  );
  // One token per active secret is sent during a rotation; any match is valid.
  const valid = signature
    .split(" ")
    .some((token) => expected.some((candidate) => safeEqual(candidate, token)));
  if (!valid) return { ok: false, reason: "bad_signature" };

  // Dedupe only after the signature checks out.
  if (seen.has(id)) return { ok: true, duplicate: true };
  seen.set(id, Date.now());
  return { ok: true };
}
`;

export const CURL_EXAMPLE = `curl -X POST "https://YOUR_WEBHOOK_URL" \\
  -H "Content-Type: application/json" \\
  -H "webhook-id: spwh_example" \\
  -H "webhook-timestamp: $(date +%s)" \\
  -H "webhook-signature: v1,<base64_hmac_sha256>" \\
  -d '{"type":"link.created","eventId":"01900000-0000-7000-8000-000000000000","timestamp":"2026-11-09T00:00:00.000Z","apiVersion":"2026-11-01","organizationId":"org_123","webhookId":"wh_123","data":{"link":{"id":"link_123","linkType":"DOCUMENT_LINK"}}}'`;

export const PAYLOAD_EXAMPLE = `// Webhook request body (JSON). The delivery id is the webhook-id header.
{
  "type": "link.created",                                  // matches your filters
  "eventId": "01900000-0000-7000-8000-000000000000",       // stable per event; shared by all endpoints
  "timestamp": "2026-11-09T00:00:00.000Z",                 // when the change happened, not delivery time
  "apiVersion": "2026-11-01",                              // same as the REST API version
  "organizationId": "org_123",
  "webhookId": "wh_123",
  "data": {                                                // event-specific, camelCase
    "link": { "id": "link_123", "linkType": "DOCUMENT_LINK" }
  },
  "workspace": { "slug": "acme", "name": "Acme Inc" },     // optional
  "userId": "user_...",                                    // optional: who made the change
  "updatedFields": ["name"]                                // optional, only on some update events
}`;
