import { isHostedImageUrl } from "@/lib/storage/hostedImageUrl";

const ORG_ICON_PREFIX = "hvelv-icon:";
export type Icon = {
  type: "emoji" | "url" | "text";
  src: string;
};
export function getOrgIconLetter(src: string, fallback = "?"): string {
  const trimmed = src.trim();
  // First code point, not first UTF-16 unit: astral emoji are surrogate pairs.
  const [first] = Array.from(trimmed);
  return (first ?? fallback).toUpperCase();
}
function isIcon(value: unknown): value is Icon {
  if (!value || typeof value !== "object") return false;
  const icon = value as { type: string; src: unknown };
  return (
    (icon.type === "emoji" || icon.type === "url" || icon.type === "text") &&
    typeof icon.src === "string" &&
    icon.src.length > 0
  );
}
function defaultOrgIcon(name: string): Icon {
  return { type: "text", src: getOrgIconLetter(name, "?") };
}
function normalizeParsedIcon(
  value: unknown,
  organizationName: string,
): Icon | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as {
    type?: string | undefined;
  };
  if (raw.type === "lucide") {
    return defaultOrgIcon(organizationName);
  }
  if (!isIcon(value)) return null;
  return { type: value.type, src: value.src };
}
export function parseOrgIcon(
  logo: string | null | undefined,
  organizationName: string,
): Icon {
  if (!logo?.trim()) {
    return defaultOrgIcon(organizationName);
  }
  const trimmed = logo.trim();
  if (trimmed.startsWith(ORG_ICON_PREFIX)) {
    try {
      const parsed: unknown = JSON.parse(trimmed.slice(ORG_ICON_PREFIX.length));
      const normalized = normalizeParsedIcon(parsed, organizationName);
      if (normalized) {
        return normalized;
      }
    } catch {
      // Unparsable prefix: fall through to URL/text parsing.
    }
  }
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:image/") ||
    isHostedImageUrl(trimmed)
  ) {
    return { type: "url", src: trimmed };
  }
  return { type: "text", src: trimmed };
}
export function serializeOrgIcon(icon: Icon): string | null {
  if (icon.type === "url") {
    return icon.src.trim() || null;
  }
  return `${ORG_ICON_PREFIX}${JSON.stringify({
    type: icon.type,
    src: icon.src,
  })}`;
}
