import { NextResponse, type NextRequest } from "next/server";

import { readCappedText } from "@/lib/api/bodyLimit";
import { handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { valueToText } from "@/lib/utils/text/format";

export const runtime = "nodejs";

type CspViolation = {
  documentUri: string;
  violatedDirective: string;
  blockedUri: string;
  sourceFile: string;
};

function violationKey(cspViolation: CspViolation): string {
  return `${cspViolation.violatedDirective}|${cspViolation.blockedUri}|${cspViolation.sourceFile}`;
}

const recent = new Map<string, number>();
const DEDUP_TTL_MS = 5 * 60 * 1000;
const DEDUP_MAX = 500;

function seenRecently(key: string): boolean {
  const now = Date.now();
  if (recent.size >= DEDUP_MAX) {
    for (const [k, ts] of recent) {
      if (now - ts > DEDUP_TTL_MS) recent.delete(k);
    }
    if (recent.size >= DEDUP_MAX) recent.clear();
  }
  const ts = recent.get(key);
  if (ts !== undefined && now - ts < DEDUP_TTL_MS) return true;
  recent.set(key, now);
  return false;
}

function parseViolations(payload: unknown): CspViolation[] {
  if (!payload || typeof payload !== "object") return [];
  const envelope = (payload as { "csp-report"?: Record<string, unknown> })[
    "csp-report"
  ];
  if (envelope && typeof envelope === "object") {
    return [
      {
        documentUri: valueToText(envelope["document-uri"]).slice(0, 300),
        violatedDirective: valueToText(
          envelope["violated-directive"] ?? envelope["effective-directive"],
        ).slice(0, 120),
        blockedUri: valueToText(envelope["blocked-uri"]).slice(0, 300),
        sourceFile: valueToText(
          envelope["source-file"] ?? envelope["line-number"],
        ).slice(0, 200),
      },
    ];
  }
  if (Array.isArray(payload)) {
    const out: CspViolation[] = [];
    for (const item of payload) {
      const body =
        item !== null && typeof item === "object"
          ? (item as { body?: Record<string, unknown> }).body
          : undefined;
      if (body && typeof body === "object") {
        out.push({
          documentUri: valueToText(body["documentURL"]).slice(0, 300),
          violatedDirective: valueToText(
            body["effectiveDirective"] ?? body["violatedDirective"],
          ).slice(0, 120),
          blockedUri: valueToText(body["blockedURL"]).slice(0, 300),
          sourceFile: valueToText(
            body["sourceFile"] ?? body["lineNumber"],
          ).slice(0, 200),
        });
      }
      if (out.length >= 10) break;
    }
    return out;
  }
  return [];
}

export async function POST(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "csp-report",
      limit: 120,
      windowSeconds: 60,
    });

    let payload: unknown;
    try {
      const text = await readCappedText(request, 64_000);
      payload = JSON.parse(text);
    } catch {
      return new NextResponse(null, { status: 204 });
    }

    for (const violation of parseViolations(payload)) {
      if (seenRecently(violationKey(violation))) continue;
      console.error("Content-Security-Policy violation", {
        documentUri: violation.documentUri,
        violatedDirective: violation.violatedDirective,
        blockedUri: violation.blockedUri,
        sourceFile: violation.sourceFile,
      });
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
    });
  }
}
