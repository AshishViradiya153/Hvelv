import "server-only";

function toApiJsonValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(toApiJsonValue);
  if (value instanceof Map) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of value) out[String(k)] = toApiJsonValue(v);
    return out;
  }
  if (value instanceof Set) return Array.from(value, toApiJsonValue);
  if (value instanceof RegExp) return String(value);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = toApiJsonValue(v);
  }
  return out;
}

/** JSON wire shape of T: Dates/RegExps → strings, Maps → records,
 * Sets → arrays, recursively. Mirrors toApiJsonValue above. */
export type DeepJson<T> = T extends Date | RegExp
  ? string
  : T extends Map<string, infer V>
    ? Record<string, DeepJson<V>>
    : T extends Set<infer U>
      ? DeepJson<U>[]
      : T extends (...args: never[]) => unknown
        ? T
        : T extends readonly (infer U)[]
          ? DeepJson<U>[]
          : T extends object
            ? { [K in keyof T]: DeepJson<T[K]> }
            : T;

export function toApiJson<T>(value: T): DeepJson<T> {
  return toApiJsonValue(value) as DeepJson<T>;
}
