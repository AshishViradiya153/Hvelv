const INLINE_URL_PATTERN =
  /https?:\/\/(?:www\.)?.[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_+.~#?&/=]*)|(?:www\.)?(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/[^\s<>"{}|\\^`[\]()]*)?/gi;

export const PROMPT_URL_RULE_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/[^\s<>"{}|\\^`[\]()]*)?\s$/i;

function trimTrailingPunctuation(value: string): string {
  return value.replace(/[),.;!?]+$/g, "");
}

export function normalizePromptUrl(raw: string): string {
  const trimmed = trimTrailingPunctuation(raw.trim());
  if (!trimmed) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  return `https://${trimmed}`;
}

export function getUrlDisplayLabel(url: string, maxLength = 32): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const path = parsed.pathname === "/" ? "" : parsed.pathname + parsed.search;
    const label = `${host}${path}`;

    if (label.length <= maxLength) {
      return label;
    }

    return `${label.slice(0, maxLength - 1)}…`;
  } catch {
    if (url.length <= maxLength) {
      return url;
    }

    return `${url.slice(0, maxLength - 1)}…`;
  }
}

type PromptTextSegment =
  { kind: "text"; value: string } | { kind: "url"; value: string };

export function segmentLineWithUrls(line: string): PromptTextSegment[] {
  if (!line) {
    return [{ kind: "text", value: "" }];
  }

  const segments: PromptTextSegment[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(INLINE_URL_PATTERN)) {
    const raw = match[0];
    if (!raw) continue;

    if (match.index > lastIndex) {
      segments.push({
        kind: "text",
        value: line.slice(lastIndex, match.index),
      });
    }

    segments.push({
      kind: "url",
      value: normalizePromptUrl(raw),
    });
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < line.length) {
    segments.push({ kind: "text", value: line.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ kind: "text", value: line }];
}

export function isLikelySingleUrl(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed)) {
    return false;
  }

  const segments = segmentLineWithUrls(trimmed);
  return segments.length === 1 && segments[0]?.kind === "url";
}
