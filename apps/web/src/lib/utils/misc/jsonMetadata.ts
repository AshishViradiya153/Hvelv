import { isJsonObject, type JsonObject } from "@/lib/types/jsonValue";

export function metadataToSource(value: unknown): string | JsonObject | null {
  if (typeof value === "string") return value;
  if (isJsonObject(value)) return value;
  return null;
}

export function parseTagIdsFromJson(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((id): id is string => typeof id === "string")
    : [];
}

export function areTagIdsSetEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = a.toSorted();
  const sb = b.toSorted();
  return sa.every((v, i) => v === sb[i]);
}
