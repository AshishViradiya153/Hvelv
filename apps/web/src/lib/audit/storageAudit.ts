import "server-only";

import {
  STORAGE_ACTION,
  type StorageAction,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { userActor, type AuditUser } from "@/lib/audit/auditActor";
import { emitAudit } from "@/lib/audit/emitAudit";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

type Details = {
  provider: string;
  bucket: string;
  region: string;
  keyPrefix: string;
  accessKeyIdLast4?: string | undefined;
};

function emit(row: RecordAuditLogOptions): Promise<void> {
  return emitAudit(row, "Storage");
}

function buildRow(
  organizationId: string,
  user: AuditUser,
  action: StorageAction,
  details: Details,
  credentialId: string,
): RecordAuditLogOptions {
  return {
    organizationId,
    action,
    actor: userActor(user),
    targets: [
      {
        type: "storage",
        id: credentialId,
        metadata: {
          provider: details.provider,
          bucket: details.bucket,
        },
      },
    ],
    metadata: details,
  };
}

export function auditConnect(args: {
  organizationId: string;
  user: AuditUser;
  credentialId: string;
  details: Details;
}): Promise<void> {
  return emit(
    buildRow(
      args.organizationId,
      args.user,
      STORAGE_ACTION.connected,
      args.details,
      args.credentialId,
    ),
  );
}

export function auditUpdate(args: {
  organizationId: string;
  user: AuditUser;
  credentialId: string;
  details: Details;
}): Promise<void> {
  return emit(
    buildRow(
      args.organizationId,
      args.user,
      STORAGE_ACTION.updated,
      args.details,
      args.credentialId,
    ),
  );
}

export function auditRotate(args: {
  organizationId: string;
  user: AuditUser;
  credentialId: string;
  details: Details;
}): Promise<void> {
  return emit(
    buildRow(
      args.organizationId,
      args.user,
      STORAGE_ACTION.rotated,
      args.details,
      args.credentialId,
    ),
  );
}

export function auditDisconnect(args: {
  organizationId: string;
  user: AuditUser;
  credentialId?: string | undefined;
  details?: Partial<Details> | undefined;
}): Promise<void> {
  return emit({
    organizationId: args.organizationId,
    action: STORAGE_ACTION.disconnected,
    actor: userActor(args.user),
    ...(args.credentialId
      ? {
          targets: [
            {
              type: "storage",
              id: args.credentialId,
              metadata: args.details?.bucket
                ? {
                    provider: args.details.provider,
                    bucket: args.details.bucket,
                  }
                : undefined,
            },
          ],
        }
      : {}),
    ...(args.details ? { metadata: args.details } : {}),
  });
}

type ScanDetails = Details & { scanPrefixes?: string[] | undefined };
type ImportDetails = Details & { mode: string; itemCount: number };

export function auditScanEnabled(args: {
  organizationId: string;
  user: AuditUser;
  credentialId: string;
  details: ScanDetails;
}): Promise<void> {
  return emit(
    buildRow(
      args.organizationId,
      args.user,
      STORAGE_ACTION.scanEnabled,
      args.details,
      args.credentialId,
    ),
  );
}

export function auditScanRevoked(args: {
  organizationId: string;
  user: AuditUser;
  credentialId?: string | undefined;
  details?: Partial<Details> | undefined;
}): Promise<void> {
  return emit({
    organizationId: args.organizationId,
    action: STORAGE_ACTION.scanRevoked,
    actor: userActor(args.user),
    ...(args.credentialId
      ? {
          targets: [
            { type: "storage", id: args.credentialId, metadata: undefined },
          ],
        }
      : {}),
    ...(args.details ? { metadata: args.details } : {}),
  });
}

export function auditImportStarted(args: {
  organizationId: string;
  user: AuditUser;
  jobId: string;
  details: ImportDetails;
}): Promise<void> {
  return emit({
    organizationId: args.organizationId,
    action: STORAGE_ACTION.importStarted,
    actor: userActor(args.user),
    targets: [
      {
        type: "storage",
        id: args.jobId,
        metadata: {
          provider: args.details.provider,
          bucket: args.details.bucket,
        },
      },
    ],
    metadata: args.details,
  });
}

export function auditImportCancelled(args: {
  organizationId: string;
  user: AuditUser;
  jobId: string;
}): Promise<void> {
  return emit({
    organizationId: args.organizationId,
    action: STORAGE_ACTION.importCancelled,
    actor: userActor(args.user),
    targets: [{ type: "storage", id: args.jobId }],
  });
}
