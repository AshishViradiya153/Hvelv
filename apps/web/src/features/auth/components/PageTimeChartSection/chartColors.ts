export function easeOutCubic(t: number) {
  return 1 - (1 - t) ** 3;
}

function getCssVarColor(name: string, fallback: string) {
  if (typeof window === "undefined") return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

export function getScopedCssVarHsl(
  el: Element | null | undefined,
  name: string,
  fallback: string,
) {
  if (typeof window === "undefined") return fallback;
  const rawFromEl = el
    ? getComputedStyle(el).getPropertyValue(name).trim()
    : "";
  const raw = rawFromEl || getCssVarColor(name, fallback);
  if (raw.includes("(")) return raw;
  return `hsl(${raw})`;
}

export function resolveCssColor(
  scopeEl: HTMLElement | null,
  cssColor: string,
  fallback: string,
) {
  if (typeof window === "undefined") return fallback;
  if (!scopeEl) return fallback;

  const probe = document.createElement("span");
  probe.style.color = cssColor;
  probe.style.position = "absolute";
  probe.style.left = "-9999px";
  probe.style.top = "0";
  probe.style.pointerEvents = "none";
  probe.style.opacity = "0";
  scopeEl.appendChild(probe);

  const resolved = getComputedStyle(probe).color;
  scopeEl.removeChild(probe);

  return resolved || fallback;
}

export function resolveTailwindColor(
  scopeEl: HTMLElement | null,
  className: string,
  cssProperty: "color" | "backgroundColor",
  fallback: string,
) {
  if (typeof window === "undefined") return fallback;
  if (!scopeEl) return fallback;

  const probe = document.createElement("span");
  probe.className = className;
  probe.style.position = "absolute";
  probe.style.left = "-9999px";
  probe.style.top = "0";
  probe.style.pointerEvents = "none";
  probe.style.opacity = "0";
  scopeEl.appendChild(probe);

  const resolved = getComputedStyle(probe)[cssProperty];
  scopeEl.removeChild(probe);

  return resolved || fallback;
}

export function rgbaFromResolvedRgb(
  resolvedRgb: string,
  alpha: number,
  fallback: string,
) {
  const m = resolvedRgb.match(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+\s*)?\)/,
  );
  if (!m) return fallback;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return fallback;
  }
  return `rgba(${r},${g},${b},${alpha})`;
}

export function rgbFromResolvedRgb(
  resolvedRgb: string,
): { r: number; g: number; b: number } | null {
  const m = resolvedRgb.match(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+\s*)?\)/,
  );
  if (!m) return null;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b))
    return null;
  return { r, g, b };
}

export function relativeLuminance({
  r,
  g,
  b,
}: {
  r: number;
  g: number;
  b: number;
}) {
  const srgb = [r, g, b].map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (srgb[0] ?? 0) + 0.7152 * (srgb[1] ?? 0) + 0.0722 * (srgb[2] ?? 0)
  );
}
