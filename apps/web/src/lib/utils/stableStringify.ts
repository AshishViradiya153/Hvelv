/** Deterministic JSON; array order is significant, so it is kept. */
export function stableStringify(value: unknown): string {
  return stringify(value, false);
}

/** Array-sorted variant: filter sets hash alike regardless of order. */
export function stableStringifySorted(value: unknown): string {
  return stringify(value, true);
}

function stringify(value: unknown, sortArrays: boolean): string {
  if (value === null || typeof value !== "object") {
    const json = JSON.stringify(value);
    return json;
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (Array.isArray(value)) {
    const serialized = value.map((entry) => stringify(entry, sortArrays));
    const items = sortArrays ? serialized.toSorted() : serialized;
    return `[${items.join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return `{${entries
    .map(
      ([key, entry]) =>
        `${JSON.stringify(key)}:${stringify(entry, sortArrays)}`,
    )
    .join(",")}}`;
}
