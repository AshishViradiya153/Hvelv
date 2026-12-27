import { parseWebhookPattern } from "./events.js";

export function webhookOperationMatchKeys(operation: {
  object: string;
  action: string;
}): string[] {
  const object = operation.object.trim();
  const action = operation.action.trim();
  if (!object || !action) {
    return [];
  }
  return [`${object}.${action}`, `*.${action}`, `${object}.*`, "*.*"];
}

export function normalizeWebhookPatterns(patterns: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of patterns) {
    const pattern = raw.trim();
    if (!pattern) continue;
    const parsed = parseWebhookPattern(pattern);
    if (!parsed) {
      throw new Error(`Unknown webhook event pattern: "${raw.trim()}"`);
    }
    const canonical = `${parsed.object}.${parsed.action}`;
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    normalized.push(canonical);
  }
  normalized.sort((a, b) => a.localeCompare(b));
  return normalized;
}

export function webhookFormRowsToPatterns(
  rows: Array<{ object: string | null; action: string }>,
): string[] {
  const patterns: string[] = [];
  for (const row of rows) {
    const action = row.action.trim();
    if (!action) continue;
    if (row.object == null && action === "*") continue;
    const object = row.object == null || row.object === "" ? "*" : row.object;
    patterns.push(`${object}.${action}`);
  }
  return normalizeWebhookPatterns(patterns);
}

export function webhookPatternsToRows(
  patterns: string[],
): Array<{ object: string | null; action: string }> {
  if (patterns.length === 0) {
    return [{ object: null, action: "*" }];
  }
  const rows = patterns.map(patternToRow);
  return ensureTrailingEmptyRow(rows);
}

function patternToRow(pattern: string): {
  object: string | null;
  action: string;
} {
  const dot = pattern.lastIndexOf(".");
  if (dot <= 0) {
    return { object: "*", action: pattern };
  }
  const object = pattern.slice(0, dot);
  const action = pattern.slice(dot + 1);
  return { object: object === "" ? null : object, action };
}

function ensureTrailingEmptyRow(
  rows: Array<{ object: string | null; action: string }>,
): Array<{ object: string | null; action: string }> {
  if (rows.length === 0 || rows[rows.length - 1]?.object) {
    return [...rows, { object: null, action: "*" }];
  }
  return rows;
}
