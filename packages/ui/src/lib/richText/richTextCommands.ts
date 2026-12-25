const INLINE_TAGS = {
  strong: "strong",
  em: "em",
  s: "s",
} as const;

export type InlineFormat = keyof typeof INLINE_TAGS;

const BLOCK_TAGS = new Set([
  "p",
  "div",
  "li",
  "ul",
  "ol",
  "blockquote",
  "pre",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

function closestBlock(
  container: Node | null,
  root: HTMLElement,
): HTMLElement | null {
  if (!container) return null;
  let element: HTMLElement | null =
    container.nodeType === Node.ELEMENT_NODE
      ? (container as HTMLElement)
      : container.parentElement;

  while (element && element !== root) {
    if (BLOCK_TAGS.has(element.localName)) return element;
    element = element.parentElement;
  }
  return null;
}

/** Returns the closest inline ancestor of node (or null) that matches `tag`. */
function closestInlineTag(
  root: HTMLElement,
  tag: InlineFormat,
): HTMLElement | null {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const anchor = selection.anchorNode;
  if (!anchor || !root.contains(anchor)) return null;

  let element: HTMLElement | null =
    anchor.nodeType === Node.ELEMENT_NODE
      ? (anchor as HTMLElement)
      : anchor.parentElement;
  while (element && element !== root) {
    if (tagNameMatches(element, tag)) return element;
    element = element.parentElement;
  }
  return null;
}

function tagNameMatches(node: HTMLElement, tag: InlineFormat): boolean {
  const name = node.localName;
  if (tag === "strong") return name === "strong" || name === "b";
  if (tag === "em") return name === "em" || name === "i";
  return name === "s" || name === "strike" || name === "del";
}

export function focusKeepingSelection(element: HTMLElement): void {
  if (document.activeElement === element) return;
  const selection = document.getSelection();
  const range = selection?.rangeCount === 1 ? selection.getRangeAt(0) : null;
  element.focus();
  if (range) {
    selection?.removeAllRanges();
    selection?.addRange(range);
  }
}

/** Toggle an inline tag around the current selection. */
export function toggleInlineFormat(root: HTMLElement, tag: InlineFormat): void {
  const selection = document.getSelection();
  if (!selection) return;
  if (selection.rangeCount === 0) return;

  const existing = closestInlineTag(root, tag);

  if (existing && root.contains(existing)) {
    unwrapElement(existing);
    return;
  }

  if (selection.isCollapsed) {
    const node = document.createElement(INLINE_TAGS[tag]);
    const range = selection.getRangeAt(0);
    range.insertNode(node);
    range.selectNodeContents(node);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
    return;
  }

  const range = selection.getRangeAt(0);

  if (range.toString().length === 0) {
    return;
  }

  const wrapper = document.createElement(INLINE_TAGS[tag]);
  const fragment = range.extractContents();
  wrapper.appendChild(fragment);
  range.insertNode(wrapper);
  range.setStartBefore(wrapper.firstChild ?? wrapper);
  range.setEndAfter(wrapper.lastChild ?? wrapper);
  selection.removeAllRanges();
  selection.addRange(range);
}

function unwrapElement(element: HTMLElement): void {
  const parent = element.parentNode;
  if (!parent) return;
  while (element.firstChild) {
    parent.insertBefore(element.firstChild, element);
  }
  parent.removeChild(element);
}

/** Wrap the selection in <a href>, or replace the enclosing link's href. */
export function createLink(root: HTMLElement, href: string): void {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  if (range.toString().length === 0) return;

  const anchor = selection.anchorNode;
  let existing: HTMLElement | null =
    anchor == null
      ? null
      : anchor.nodeType === Node.ELEMENT_NODE
        ? (anchor as HTMLElement)
        : anchor.parentElement;
  while (existing && existing !== root) {
    if (existing.localName === "a") break;
    existing = existing.parentElement;
  }
  if (existing && existing.localName === "a" && root.contains(existing)) {
    existing.setAttribute("href", href);
    return;
  }

  const wrapper = document.createElement("a");
  wrapper.setAttribute("href", href);
  const fragment = range.extractContents();
  wrapper.appendChild(fragment);
  range.insertNode(wrapper);
  range.setStartBefore(wrapper.firstChild ?? wrapper);
  range.setEndAfter(wrapper.lastChild ?? wrapper);
  selection.removeAllRanges();
  selection.addRange(range);
}

export function toggleList(root: HTMLElement, type: "ul" | "ol"): void {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  let range = selection.getRangeAt(0);
  if (range.startContainer === root || !root.contains(range.startContainer)) {
    const text = root.querySelector("p, li, div, h1, h2, h3, h4, h5, h6");
    if (text && text.firstChild) {
      const targetRange = document.createRange();
      targetRange.selectNodeContents(text.firstChild);
      selection.removeAllRanges();
      selection.addRange(targetRange);
      range = targetRange;
    } else {
      const targetRange = document.createRange();
      targetRange.selectNodeContents(root);
      targetRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(targetRange);
      range = targetRange;
    }
  }

  // Work on the block that starts at the range start.
  const startContainer = range.startContainer;
  const block = closestBlock(startContainer, root);

  if (block && block.localName === "li") {
    const list = block.parentElement;
    if (list && list.localName === type) {
      unwrapListItem(root, block, list);
      return;
    }
  }
  if (block && (block.localName === "ul" || block.localName === "ol")) {
    if (block.localName === type) {
      unwrapWholeList(block);
      return;
    }
    // Already a list of the other kind: convert by replacing tagName.
    const replacement = document.createElement(type);
    while (block.firstChild) replacement.appendChild(block.firstChild);
    block.parentNode?.replaceChild(replacement, block);
    return;
  }

  // Wrap direct inline content (or top-level text) into the list.
  if (block) {
    if (block.localName === "li") {
      const list = block.parentElement;
      if (list && list.localName !== type) {
        const replacement = document.createElement(type);
        while (list.firstChild) replacement.appendChild(list.firstChild);
        list.parentNode?.replaceChild(replacement, list);
        return;
      }
      if (list && list.localName === type) {
        return;
      }
    }
    // Plain block: wrap the block's contents in an <li> inside a new <ul>.
    const list = document.createElement(type);
    const item = document.createElement("li");
    while (block.firstChild) item.appendChild(block.firstChild);
    list.appendChild(item);
    block.parentNode?.replaceChild(list, block);
    return;
  }

  // No block ancestor found: wrap the range contents in a new list item.
  const list = document.createElement(type);
  const item = document.createElement("li");
  const fragment = range.extractContents();
  item.appendChild(fragment);
  list.appendChild(item);
  range.insertNode(list);
  range.setStartBefore(item);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function unwrapListItem(
  _root: HTMLElement,
  item: HTMLElement,
  list: HTMLElement,
): void {
  const parent = list.parentNode;
  if (!parent) return;
  // Order-preserving split: sibling items before/after this one keep their
  // list; this item's contents are unwrapped in place.
  const tag = list.localName as "ul" | "ol";
  const before = document.createElement(tag);
  const after = document.createElement(tag);
  while (item.previousElementSibling) {
    before.prepend(item.previousElementSibling);
  }
  while (item.nextElementSibling) {
    after.appendChild(item.nextElementSibling);
  }
  const fragment = document.createDocumentFragment();
  if (before.firstChild) fragment.appendChild(before);
  while (item.firstChild) fragment.appendChild(item.firstChild);
  if (after.firstChild) fragment.appendChild(after);
  parent.replaceChild(fragment, list);
}

function unwrapWholeList(list: HTMLElement): void {
  // Move each <li>'s contents out as plain blocks (not the <li> elements).
  const parent = list.parentNode;
  if (!parent) return;
  while (list.firstChild) {
    const li = list.firstChild as HTMLElement;
    while (li.firstChild) parent.insertBefore(li.firstChild, list);
    li.remove();
  }
  parent.removeChild(list);
}

/** Whether the current selection is inside the given inline tag. */
export function queryInlineState(
  root: HTMLElement,
  tag: InlineFormat,
): boolean {
  return closestInlineTag(root, tag) !== null;
}

/** Whether the current selection is inside the given list type. */
export function queryListState(root: HTMLElement, type: "ul" | "ol"): boolean {
  const selection = document.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const anchor = selection.anchorNode;
  if (!anchor || !root.contains(anchor)) return false;

  let element: HTMLElement | null =
    anchor.nodeType === Node.ELEMENT_NODE
      ? (anchor as HTMLElement)
      : anchor.parentElement;
  while (element && element !== root) {
    if (element.localName === type) return true;
    element = element.parentElement;
  }
  return false;
}
