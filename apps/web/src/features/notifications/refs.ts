import { orgSettingsUrl } from "@/lib/utils/routes/settingsRoutes";

/** `[[label|kind:id]]` — the token notification emitters embed in copy. */
const TOKEN = /\[\[([^[\]|]+)\|([a-z]+:[^[\]|]+)\]\]/g;

interface Ref {
  label: string;
  kind: string;
  id: string;
}

export interface Segment {
  text: string;
  /** Present only for redirectable tokens. */
  ref?: Ref | undefined;
}

export function parseRefs(text: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(TOKEN)) {
    const raw = match[0];
    const index = match.index;
    if (index > cursor) {
      segments.push({ text: text.slice(cursor, index) });
    }
    const label = match[1];
    const target = match[2];
    const separator = target?.indexOf(":") ?? -1;
    const kind = target?.slice(0, separator);
    const id = target?.slice(separator + 1);
    if (label && kind && id) {
      segments.push({ text: raw, ref: { label, kind, id } });
    } else {
      segments.push({ text: raw });
    }
    cursor = index + raw.length;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

/** Plain-text copy for email: ref tokens become their labels, never UUIDs. */
export function plainTextFromRefs(text: string): string {
  return parseRefs(text)
    .map((segment) => segment.ref?.label ?? segment.text)
    .join("");
}

/** Route for a ref, resolved from the org slug at render time. */
export function refHref(
  kind: string,
  id: string,
  organizationSlug: string | null | undefined,
): string | null {
  if (!organizationSlug) return null;
  switch (kind) {
    case "viewer":
      return `/organization/${organizationSlug}/contacts/${id}`;
    case "link":
      return `/organization/${organizationSlug}/links/${id}`;
    case "room":
      return `/organization/${organizationSlug}/datarooms/${id}`;
    case "member":
      return orgSettingsUrl(organizationSlug, "members");
    default:
      return null;
  }
}
