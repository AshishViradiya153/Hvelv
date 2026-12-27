import "server-only";

import { internalAuthHeader } from "@/lib/api/internalAuth";
import { env } from "@/lib/env";

const PATH = "/api/mupdf/annotate-document";

export function annotateUrl(): string {
  const url = env.ANNOTATE_DOCUMENT_URL?.trim();
  if (url) {
    try {
      const parsed = new URL(url);
      if (!parsed.pathname || parsed.pathname === "/") {
        return `${url.replace(/\/+$/, "")}${PATH}`;
      }
      return url;
    } catch {
      return `${url.replace(/\/+$/, "")}${PATH}`;
    }
  }

  const base = process.env["NEXT_PUBLIC_APP_URL"] || env.BETTER_AUTH_URL;
  if (!base) {
    throw new Error("Annotate document endpoint URL is not configured");
  }

  return `${base.trim().replace(/\/+$/, "")}${PATH}`;
}

export function fetchAnnotate(body: unknown): Promise<Response> {
  return fetch(annotateUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...internalAuthHeader(),
    },
    body: JSON.stringify(body),
    // Annotating large PDFs is legitimately slow, but never unbounded.
    signal: AbortSignal.timeout(120_000),
  });
}
