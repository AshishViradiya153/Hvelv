import { parseBody } from "./parseBody";

/** Atomic, non-editable values stored as a span attribute so they survive the HTML round trip. */
const PILL_ATTRIBUTE = "data-pill";
const PILL_VALUE_ATTRIBUTE = "data-value";

export type RichTextPillKind = "email" | "url" | "accessList";

function pillSelector(kind: RichTextPillKind): string {
  return `[${PILL_ATTRIBUTE}="${kind}"]`;
}

/** The values of every pill of `kind` in the editor HTML, in document order. */
export function readPillValues(html: string, kind: RichTextPillKind): string[] {
  if (!html) return [];
  const body = parseBody(html);
  if (!body) return [];
  const values: string[] = [];
  for (const el of body.querySelectorAll(pillSelector(kind))) {
    const value = el.getAttribute(PILL_VALUE_ATTRIBUTE);
    if (value) values.push(value);
  }
  return values;
}

/** Plain text with pills replaced by their values, so a URL pill round-trips to the pasted URL. */
export function readPillPlainText(
  html: string,
  kind: RichTextPillKind,
): string {
  if (!html) return "";
  const body = parseBody(html);
  if (!body) return "";
  for (const el of body.querySelectorAll(pillSelector(kind))) {
    el.replaceWith(
      body.ownerDocument.createTextNode(
        el.getAttribute(PILL_VALUE_ATTRIBUTE) ?? "",
      ),
    );
  }
  return body.textContent.replace(/\u00a0/g, " ");
}

function escapeAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Pill HTML for the editor's pill node view. */
function pillHtml(
  kind: RichTextPillKind,
  value: string,
  label?: string,
): string {
  const text = label ?? value;
  return `<span ${PILL_ATTRIBUTE}="${kind}" ${PILL_VALUE_ATTRIBUTE}="${escapeAttribute(
    value,
  )}" contenteditable="false">${escapeText(text)}</span>`;
}

/** Atomic wrapper carrying the pill value; visual content comes from the caller. */
/** Trailing space lets the user keep typing after the inserted pill. */
export function insertPillAtCaret(
  element: HTMLElement,
  kind: RichTextPillKind,
  value: string,
  node?: Node | string,
): void {
  const selection = document.getSelection();
  const range =
    selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  const target =
    range && element.contains(range.commonAncestorContainer)
      ? range
      : placeCaretAtEndRange(element);

  let fragment: DocumentFragment;
  if (node instanceof Node) {
    // A live node - a React-mounted chip must keep its identity.
    fragment = document.createDocumentFragment();
    fragment.appendChild(node);
    fragment.appendChild(document.createTextNode("\u00a0"));
  } else {
    const template = document.createElement("template");
    template.innerHTML = `${node ?? pillHtml(kind, value)}&nbsp;`;
    fragment = template.content;
  }

  target.deleteContents();
  target.insertNode(fragment);
  target.collapse(false);
}

/** Replaces the URL just typed with a pill. Returns true when something was replaced. */
export function promoteTrailingUrlToPill(
  element: HTMLElement,
  kind: RichTextPillKind,
  pattern: RegExp,
  toValue: (raw: string) => string | null,
): boolean {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  if (!element.contains(range.startContainer)) return false;

  const textNode = findTextNodeBefore(range.startContainer, range.startOffset);
  if (!textNode) return false;

  const offset =
    range.startContainer.nodeType === Node.ELEMENT_NODE
      ? textNode.data.length
      : Math.min(range.startOffset, textNode.data.length);
  const before = textNode.data.slice(0, offset);
  const match = pattern.exec(before);
  if (!match) return false;

  const raw = match[0];
  const value = toValue(raw.trim());
  if (!value) return false;

  const start = match.index;
  const end = offset;
  const rangeToReplace = document.createRange();
  rangeToReplace.setStart(textNode, start);
  rangeToReplace.setEnd(textNode, end);

  const template = document.createElement("template");
  template.innerHTML = pillHtml(kind, value);
  const pill = template.content.firstElementChild as HTMLElement | null;
  rangeToReplace.deleteContents();
  rangeToReplace.insertNode(template.content);

  const selectionAfter = document.getSelection();
  if (selectionAfter && pill?.parentNode) {
    const after = document.createRange();
    after.setStartAfter(pill);
    after.collapse(true);
    selectionAfter.removeAllRanges();
    selectionAfter.addRange(after);
  }
  return true;
}

/** The text node immediately before the caret, if the caret is in one. */
function findTextNodeBefore(node: Node, offset: number): Text | null {
  if (node.nodeType === 3) {
    const text = node as Text;
    return offset > 0 ? text : null;
  }
  if (node.nodeType !== 1) return null;

  const children = node.childNodes;
  for (let index = Math.min(offset, children.length) - 1; index >= 0; index--) {
    const child = children[index];
    if (!child) continue;
    if (child.nodeType === 3) return child as Text;
    if (child.nodeType === 1) {
      if ((child as HTMLElement).hasAttribute("data-pill")) continue;
      const found = findTextNodeBefore(child, child.childNodes.length);
      if (found) return found;
    }
  }
  return null;
}

function placeCaretAtEndRange(element: HTMLElement): Range {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  const selection = document.getSelection();
  if (selection) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
  return range;
}
