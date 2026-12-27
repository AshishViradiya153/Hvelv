/** Parse an HTML fragment into a body element (SSR-safe: null without DOMParser). */
export function parseBody(html: string): HTMLElement | null {
  if (typeof DOMParser === "undefined") return null;
  const doc = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    "text/html",
  );
  return doc.body;
}
