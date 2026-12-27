import "server-only";

import {
  isStorageProvider,
  parseCustomerStorage,
  type CustomerStorageV1,
  type StorageProvider,
  type StorageTarget,
} from "@hvelv/object-storage";

import { parseOrgMetadata } from "@/features/organization/shared/utils/organizationMetadata";
import type { JsonObject } from "@/lib/types/jsonValue";
import { S3_KEY_OMIT_REGION_PREFIX } from "@/lib/utils/awsRegion";

import { normalizePrefix } from "./keyPrefix";
import { getS3StorageSettings, hostedRegion } from "./s3Config";

/** Hosted region when metadata/key omit one. */
export const HOSTED_DEFAULT_REGION = S3_KEY_OMIT_REGION_PREFIX;

type CustomerTarget = {
  kind: "customer";
  customer: NonNullable<ReturnType<typeof parseCustomerStorage>>;
  /** Write prefix in the customer bucket, e.g. `organizationId/hvelv/`. */
  prefix: string;
};

type HostedTarget = {
  kind: "hosted";
  region: string;
};

export type StorageRoute = CustomerTarget | HostedTarget;

export function resolveRoute(args: {
  organizationId: string;
  organizationMetadata: string | JsonObject | null | undefined;
  filePath?: string | null | undefined;
}): StorageRoute {
  const customer = parseCustomerStorage(args.organizationMetadata);
  if (!customer) {
    // Fail closed: an org that configured BYO storage but whose config no
    // longer parses must not silently fall back to the hosted bucket.
    const meta = parseOrgMetadata(
      typeof args.organizationMetadata === "string"
        ? args.organizationMetadata
        : args.organizationMetadata
          ? JSON.stringify(args.organizationMetadata)
          : null,
    );
    if (meta["customerObjectStorage"] !== undefined) {
      throw new Error(
        "Customer storage configuration is invalid; reconnect storage in workspace settings.",
      );
    }
    return {
      kind: "hosted",
      region: hostedRegion(args.organizationMetadata, args.filePath),
    };
  }

  const inner = normalizePrefix(customer.keyPrefix ?? "hvelv/");
  const prefix = `${args.organizationId}/${inner}`;

  const filePath = args.filePath;
  if (filePath == null || filePath === "" || filePath.startsWith(prefix)) {
    return { kind: "customer", customer, prefix };
  }

  return {
    kind: "hosted",
    region: hostedRegion(args.organizationMetadata, filePath),
  };
}

/** Serializable target used by claim/finalize/cleanup after settings may change. */
export function toTarget(target: StorageRoute): StorageTarget {
  if (target.kind === "customer") {
    return toCustomerTarget(target.customer);
  }
  return {
    kind: "hosted_aws",
    bucket: getS3StorageSettings(target.region).bucket,
    region: target.region,
  };
}

function toCustomerTarget(customer: CustomerStorageV1): StorageTarget {
  return {
    kind: "customer_s3_compatible",
    provider: customer.provider ?? "aws_s3",
    endpoint: customer.endpoint,
    bucket: customer.bucket,
    region: customer.region,
    credentialId: customer.credentialId,
    ...(customer.forcePathStyle != null
      ? { forcePathStyle: customer.forcePathStyle }
      : {}),
    ...(customer.keyPrefix != null ? { keyPrefix: customer.keyPrefix } : {}),
  };
}

export function targetForPath(args: {
  organizationId: string;
  organizationMetadata: string | JsonObject | null | undefined;
  filePath?: string | null | undefined;
}): StorageTarget {
  return toTarget(resolveRoute(args));
}

/** JSON form for TUS metadata (TUS metadata values are strings). */
export function targetMetadata(target: StorageTarget): string {
  return JSON.stringify(toFields(target));
}

export function targetFromMetadata(
  metadata: Record<string, unknown> | undefined,
): StorageTarget | undefined {
  const raw = metadata?.["storageTarget"];
  if (typeof raw !== "string") return undefined;
  try {
    const fields = parseTargetFields(JSON.parse(raw));
    return fields ? fromFields(fields) : undefined;
  } catch {
    return undefined;
  }
}

export type TargetFields = {
  bucket: string;
  region: string;
  provider: string;
  endpoint: string | null;
  credentialId: string | null;
  keyPrefix: string | null;
  forcePathStyle: boolean | null;
};

export function toFields(target: StorageTarget): TargetFields {
  if (target.kind === "hosted_aws") {
    return {
      bucket: target.bucket,
      region: target.region,
      provider: "aws_s3",
      endpoint: null,
      credentialId: null,
      keyPrefix: null,
      forcePathStyle: null,
    };
  }
  return {
    bucket: target.bucket,
    region: target.region,
    provider: target.provider,
    endpoint: target.endpoint,
    credentialId: target.credentialId,
    keyPrefix: target.keyPrefix ?? null,
    forcePathStyle: target.forcePathStyle ?? null,
  };
}

/** Parse fields stored in JSON (e.g. TUS upload metadata). */
function parseTargetFields(value: unknown): TargetFields | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const fields = value as Record<string, unknown>;
  if (
    typeof fields["bucket"] !== "string" ||
    typeof fields["region"] !== "string" ||
    typeof fields["provider"] !== "string"
  ) {
    return null;
  }
  return {
    bucket: fields["bucket"],
    region: fields["region"],
    provider: fields["provider"],
    endpoint:
      typeof fields["endpoint"] === "string" ? fields["endpoint"] : null,
    credentialId:
      typeof fields["credentialId"] === "string"
        ? fields["credentialId"]
        : null,
    keyPrefix:
      typeof fields["keyPrefix"] === "string" ? fields["keyPrefix"] : null,
    forcePathStyle:
      typeof fields["forcePathStyle"] === "boolean"
        ? fields["forcePathStyle"]
        : null,
  };
}

export function fromFields(fields: TargetFields): StorageTarget {
  if (!fields.credentialId) {
    return {
      kind: "hosted_aws",
      bucket: fields.bucket,
      region: fields.region,
    };
  }
  if (!fields.endpoint) {
    throw new Error("Customer storage target is missing its endpoint");
  }
  const provider: StorageProvider = isStorageProvider(fields.provider)
    ? fields.provider
    : "aws_s3";
  return {
    kind: "customer_s3_compatible",
    provider,
    endpoint: fields.endpoint,
    bucket: fields.bucket,
    region: fields.region,
    credentialId: fields.credentialId,
    ...(fields.keyPrefix != null ? { keyPrefix: fields.keyPrefix } : {}),
    ...(fields.forcePathStyle != null
      ? { forcePathStyle: fields.forcePathStyle }
      : {}),
  };
}

export function targetFingerprint(target: StorageTarget): string {
  if (target.kind === "hosted_aws") {
    return ["hosted", target.bucket, target.region].join("\0");
  }
  return [
    "customer",
    target.provider,
    target.endpoint,
    target.bucket,
    target.region,
    target.credentialId,
    target.keyPrefix ?? "hvelv/",
    target.forcePathStyle === true ? "1" : "0",
  ].join("\0");
}
