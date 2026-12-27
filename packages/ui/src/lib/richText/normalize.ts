import { RICH_TEXT_TAGS } from "@hvelv/shared/lib/richText";

import { parseBody } from "./parseBody";

/** Must emit exactly `RICH_TEXT_TAGS`; the server strips anything else on the way in. */
const ALLOWED_TAGS = new Set<string>(RICH_TEXT_TAGS);

/** `execCommand` emits `<b>/<i>/<strike>/<div>`; the server accepts `<strong>/<em>/<s>/<p>`. */
const TAG_ALIASES: Record<string, string> = {
  b: "strong",
  strong: "strong",
  i: "em",
  em: "em",
  s: "s",
  strike: "s",
  del: "s",
  div: "p",
};

const DROP_WITH_CONTENT = new Set(["script", "style", "template", "noscript"]);

/** `font-weight: bold` on a span means bold, whatever the tag says. */
function spanIsBold(el: Element): boolean {
  return /font-weight\s*:\s*(bold|[6-9]00)/i.test(
    el.getAttribute("style") ?? "",
  );
}

function spanIsItalic(el: Element): boolean {
  return /font-style\s*:\s*italic/i.test(el.getAttribute("style") ?? "");
}

/** Unknown elements keep their text but lose their box; known ones become aliases. */
function convertChildren(node: Node, doc: Document): Node[] {
  const result: Node[] = [];

  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 3 /* text */) {
      result.push(child);
      continue;
    }
    if (child.nodeType !== 1 /* element */) continue;

    const el = child as Element;
    const tag = el.tagName.toLowerCase();

    if (DROP_WITH_CONTENT.has(tag)) continue;

    let replacement: HTMLElement | null = null;

    // A pill carries its value in an attribute, so it has to survive the
    // round trip even though the server's sanitizer does not know the tag.
    if (el.hasAttribute("data-pill")) {
      replacement = doc.createElement("span");
      for (const attribute of Array.from(el.attributes)) {
        replacement.setAttribute(attribute.name, attribute.value);
      }
    } else if (TAG_ALIASES[tag]) {
      replacement = doc.createElement(TAG_ALIASES[tag]);
    } else if (tag === "span" && (spanIsBold(el) || spanIsItalic(el))) {
      if (spanIsBold(el) && spanIsItalic(el)) {
        replacement = doc.createElement("strong");
        const em = doc.createElement("em");
        replacement.appendChild(em);
        for (const converted of convertChildren(el, doc)) {
          em.appendChild(converted);
        }
        result.push(replacement);
        continue;
      }
      replacement = doc.createElement(spanIsBold(el) ? "strong" : "em");
    } else if (ALLOWED_TAGS.has(tag)) {
      replacement = doc.createElement(tag);
      if (tag === "a") {
        const href = el.getAttribute("href") ?? "";
        // The server only allows http(s) links, and rewrites rel/target.
        if (/^https?:\/\//i.test(href)) {
          replacement.setAttribute("href", href);
          replacement.setAttribute("rel", "noopener noreferrer nofollow");
          replacement.setAttribute("target", "_blank");
        }
      }
    }

    if (!replacement) {
      // An unknown tag keeps its text but not its box.
      result.push(...convertChildren(el, doc));
      continue;
    }

    for (const converted of convertChildren(el, doc)) {
      replacement.appendChild(converted);
    }
    result.push(replacement);
  }

  return result;
}

/** Rewrites editor HTML into the vocabulary the server's sanitizer allows. */
export function normalizeRichTextHtml(html: string): string {
  if (!html) return "";

  const body = parseBody(html);
  if (!body) return html;

  const doc = body.ownerDocument;
  const target = doc.createElement("div");
  for (const node of convertChildren(body, doc)) {
    target.appendChild(node);
  }
  return target.innerHTML.replace(/<!--[\s\S]*?-->/g, "");
}
