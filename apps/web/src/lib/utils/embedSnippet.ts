/** Canonical embed snippet shared by dialog and oEmbed: titled frame, no-referrer, permission
 * delegation, origin-checked script swapping in a plain link on viewer error. */
export function escapeDoubleQuotedAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildIframeCode(
  embedUrl: string,
  linkName?: string | null,
  size?: { width: number; height: number },
): string {
  const safeSrc = escapeDoubleQuotedAttr(embedUrl);
  const title = escapeDoubleQuotedAttr(
    linkName?.trim() ? `Hvelv embed: ${linkName.trim()}` : "Hvelv embed",
  );
  let origin = "";
  try {
    origin = new URL(embedUrl).origin;
  } catch {
    // Unparseable embed URL: origin checks in the snippet will simply
    // never match, which fails closed to no fallback swap.
  }
  const safeOrigin = escapeDoubleQuotedAttr(origin);
  const width = size?.width ?? 800;
  const height = size?.height ?? 600;
  return `<iframe
  src="${safeSrc}"
  title="${title}"
  referrerpolicy="no-referrer"
  allow="fullscreen; picture-in-picture; autoplay"
  allowfullscreen
  loading="lazy"
  width="${width}"
  height="${height}"
  style="width: 100%; max-width: 100%; height: ${height}px; border: none; border-radius: 12px;"
></iframe>
<noscript><a href="${safeSrc}">View the shared content</a></noscript>
<script>
(function () {
  var frame = document.currentScript.previousElementSibling;
  while (frame && frame.tagName !== "IFRAME") {
    frame = frame.previousElementSibling;
  }
  if (!frame) return;
  var fallback = document.createElement("p");
  fallback.innerHTML = '<a href="${safeSrc}" target="_blank" rel="noopener">Open the shared content</a>';
  fallback.style.display = "none";
  frame.after(fallback);
  window.addEventListener("message", function (event) {
    if (event.origin !== "${safeOrigin}" || event.source !== frame.contentWindow) return;
    var data = event.data || {};
    if (data.source !== "hvelv:embed") return;
    if (data.type === "error") {
      frame.style.display = "none";
      fallback.style.display = "";
    }
  });
})();
</script>`;
}
