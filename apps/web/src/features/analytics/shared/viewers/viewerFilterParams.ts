import { z } from "zod";

export const ANON_VIEWER = "__anonymous__";

export const ANONYMOUS_VIEWER_LABEL = "Anonymous viewer";

export type ViewerOption = {
  value: string;
  label: string;
  visitCount: number;
};

export const viewerOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
  visitCount: z.number(),
});

function decodeEmailPart(part: string): string | null {
  try {
    return decodeURIComponent(part.trim());
  } catch {
    return null;
  }
}

function parseEmailsCsv(param: string | null): string[] | undefined {
  if (param === null) return undefined;
  if (param === "") return [];
  return param
    .split(",")
    .flatMap((part) => {
      const email = decodeEmailPart(part);
      return email ? [email] : [];
    })
    .filter(Boolean);
}

export function parseViewerEmails(
  searchParams: URLSearchParams,
): string[] | undefined {
  const values = searchParams.getAll("viewerEmails");
  if (values.length === 0) return undefined;
  const emails = [
    ...new Set(values.flatMap((value) => parseEmailsCsv(value) ?? [])),
  ];
  // Present-but-empty/invalid scopes to nobody (mirrors the viewIds branch);
  // returning undefined here would silently widen to all viewers.
  return emails;
}

export function encodeViewerEmails(emails: string[]): string {
  return emails.map((email) => encodeURIComponent(email)).join(",");
}
