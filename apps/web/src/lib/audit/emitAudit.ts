import "server-only";

import { nanoid } from "nanoid";

import { stampAuditRow } from "@/lib/audit/auditEnvelope";
import {
  recordAuditLog,
  type RecordAuditLogOptions,
} from "@/lib/tinybird/recordAuditLog";

/** Stamp rows synchronously: occurredAt is action time; operationId rows derive retry-safe ids. */
export function emitAudit(
  rows: RecordAuditLogOptions | RecordAuditLogOptions[],
  label: string,
): Promise<void> {
  // recordAuditLog owns validation, retry, waitUntil and failure reporting.
  const batchId = `audit_${nanoid()}`;
  const occurredAt = new Date();
  const list = Array.isArray(rows) ? rows : [rows];
  const stamped = list.map((row, index) =>
    stampAuditRow(row, index, {
      fallbackEventId: Array.isArray(rows) ? `${batchId}_${index}` : batchId,
      occurredAt,
    }),
  );
  const labelled = stamped.map((row) => ({
    ...row,
    metadata: { ...row.metadata, auditLabel: label },
  }));
  const only = labelled[0];
  return recordAuditLog(Array.isArray(rows) || !only ? labelled : only);
}
