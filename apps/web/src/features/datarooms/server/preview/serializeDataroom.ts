import "server-only";

import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";

export interface DataroomWire {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  isArchived: boolean;
  enableQA: boolean;
  roomOnlyUploads: boolean;
  purposeType: string | null;
  customPurpose: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DataroomWireInput {
  id: string;
  name: string;
  description: string | null;
  organizationId: string;
  isArchived: boolean;
  enableQA: boolean;
  roomOnlyUploads: boolean;
  purposeType?: string | null | undefined;
  customPurpose?: string | null | undefined;
  tags?: unknown;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

export function serializeDataroom(row: DataroomWireInput): DataroomWire {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    organizationId: row.organizationId,
    isArchived: row.isArchived,
    enableQA: row.enableQA,
    roomOnlyUploads: row.roomOnlyUploads,
    purposeType: row.purposeType ?? null,
    customPurpose: row.customPurpose ?? null,
    tags: parseTagIdsFromJson(row.tags),
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
  };
}
