import "server-only";

import sanitizeHtml from "sanitize-html";

import { NON_TEXT_TAGS, RICH_TEXT_TAGS } from "@hvelv/shared/lib/richText";

import { ALLOWED_SCHEMES, safeHref } from "@/lib/utils/richTextPolicy";

const RICH_TEXT_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [...RICH_TEXT_TAGS],
  nonTextTags: [...NON_TEXT_TAGS],
  allowedAttributes: {
    a: ["href", "rel", "target"],
  },
  allowedSchemes: [...ALLOWED_SCHEMES],
  allowProtocolRelative: false,
  transformTags: {
    // Same href policy as the DOM sanitizer, so the two cannot drift.
    a: (tagName, attribs) => {
      const href = attribs["href"] ? safeHref(attribs["href"]) : null;
      return {
        tagName,
        attribs: {
          ...(href ? { href } : {}),
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      };
    },
  },
};

export function sanitizeRichTextHtmlServer(inputHtml: string): string {
  if (typeof inputHtml !== "string" || inputHtml.length === 0) return "";
  return sanitizeHtml(inputHtml, RICH_TEXT_OPTIONS);
}
