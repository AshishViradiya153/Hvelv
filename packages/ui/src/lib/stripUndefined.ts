export type DefinedTopLevel<T extends object> = {
  [K in keyof T]-?: Exclude<T[K], undefined>;
};

export function stripUndefined<T extends object>(props: T): DefinedTopLevel<T> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if (value !== undefined) out[key] = value;
  }
  return out as DefinedTopLevel<T>;
}
