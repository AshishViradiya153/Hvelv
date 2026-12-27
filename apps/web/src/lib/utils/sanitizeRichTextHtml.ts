import { NON_TEXT_TAGS, RICH_TEXT_TAGS } from "@hvelv/shared/lib/richText";

import { safeHref } from "@/lib/utils/richTextPolicy";

const ALLOWED_TAGS = new Set<string>(RICH_TEXT_TAGS);
const NON_TEXT_TAG_SET = new Set<string>(NON_TEXT_TAGS);

export function sanitizeRichTextHtml(inputHtml: string): string {
  if (typeof window === "undefined") return "";

  let doc: Document;
  try {
    doc = new DOMParser().parseFromString(inputHtml, "text/html");
  } catch {
    return "";
  }

  const root = doc.body;

  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) walk(child);
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (NON_TEXT_TAG_SET.has(tag)) {
      el.remove();
      return;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      el.replaceWith(...Array.from(el.childNodes));
      return;
    }

    for (const attr of Array.from(el.attributes)) {
      if (tag !== "a" || attr.name.toLowerCase() !== "href") {
        el.removeAttribute(attr.name);
      }
    }

    if (tag !== "a") return;

    const href = safeHref(el.getAttribute("href") ?? "");
    if (href) el.setAttribute("href", href);
    else el.removeAttribute("href");
    el.setAttribute("rel", "noopener noreferrer nofollow");
    el.setAttribute("target", "_blank");
  };

  for (const child of Array.from(root.childNodes)) walk(child);
  return root.innerHTML;
}
