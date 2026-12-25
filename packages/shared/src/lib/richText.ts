export const COMMENT_BODY_MAX_LENGTH = 5000;

export const RICH_TEXT_TAGS = [
  "p",
  "br",
  "strong",
  "em",
  "s",
  "code",
  "ul",
  "ol",
  "li",
  "a",
] as const;

export const NON_TEXT_TAGS = [
  "script",
  "style",
  "textarea",
  "option",
  "noscript",
] as const;

export function getRichTextPlainLength(html: string): number {
  if (!html) return 0;
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(
      `<body>${html}</body>`,
      "text/html",
    );
    for (const element of Array.from(
      doc.body.querySelectorAll(NON_TEXT_TAGS.join(",")),
    )) {
      element.remove();
    }
    return doc.body.textContent.trim().length;
  }
  const stripped = html.replace(
    /<(script|style|textarea|option|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,
    "",
  );
  const withoutTags = stripped
    .replace(/<br\s*\/?>/gi, "")
    .replace(/<[^>]*>/g, "");
  return decodeHtmlEntities(withoutTags).trim().length;
}

export function decodeHtmlEntities(text: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    mdash: "—",
    ndash: "–",
  };
  return text
    .replace(
      /&([a-z]+);/gi,
      (match: string, name: string) => named[name.toLowerCase()] ?? match,
    )
    .replace(/&#(\d+|[xX][0-9a-fA-F]+);/g, (match: string, hex: string) => {
      const cp = hex.toLowerCase().startsWith("x")
        ? Number.parseInt(hex.slice(1), 16)
        : Number.parseInt(hex, 10);
      if (
        !Number.isFinite(cp) ||
        cp < 0 ||
        cp > 0x10ffff ||
        (cp >= 0xd800 && cp <= 0xdfff)
      ) {
        return match;
      }
      return String.fromCodePoint(cp);
    });
}

export function isRichTextEmpty(html: string): boolean {
  return getRichTextPlainLength(html) === 0;
}
