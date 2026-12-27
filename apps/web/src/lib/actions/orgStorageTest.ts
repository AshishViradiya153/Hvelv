import { S3 } from "@aws-sdk/client-s3";
import { z } from "zod";

import { needsEndpoint, parseCustomerStorage } from "@hvelv/object-storage";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { assertPrivateS3Write } from "@/features/billing/server/license";
import { parseOrgMetadata } from "@/features/organization/shared/utils/organizationMetadata";
import { fromZodError } from "@/lib/api/errors";
import { getOrgMetadata } from "@/lib/api/organizationLookup";
import { parseStorage, type StorageMeta } from "@/lib/storage/customerMeta";
import { getStorageCreds } from "@/lib/storage/storageCreds";

import {
  awsS3EndpointFromRegion,
  makeS3Client,
  normalizeEndpoint,
  probeStorage,
  unwrapTransitCreds,
} from "./orgStorageClient";
import { testSchema } from "./orgStorageShared";

export const testStorageConn = withActionAuthAndOrg<
  z.infer<typeof testSchema>,
  | {
      ok: true;
    }
  | {
      ok: false;
      code: string;
      message: string;
    }
>(
  async (
    context: OrgActionContext,
    params: z.infer<typeof testSchema>,
  ): Promise<
    ActionOutcome<
      | {
          ok: true;
        }
      | {
          ok: false;
          code: string;
          message: string;
        }
    >
  > => {
    const parsed = testSchema.safeParse(params);
    if (!parsed.success) {
      const { error } = fromZodError(parsed.error);
      return { success: false, error: error.message };
    }
    try {
      await assertPrivateS3Write(context.organization.id);
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Private S3 storage add-on is required to test external storage.",
      };
    }
    const decoded = await unwrapTransitCreds(parsed.data, context);
    if ("error" in decoded) {
      return { success: false, error: decoded.error };
    }
    const validated = decoded;
    const organizationId = context.organization.id;
    let client: S3;
    try {
      client = await makeS3Client({
        provider: validated.provider,
        endpoint: validated.endpoint,
        bucket: validated.bucket,
        region: validated.region,
        forcePathStyle: validated.forcePathStyle,
        credentials: {
          accessKeyId: validated.accessKeyId,
          secretAccessKey: validated.secretAccessKey,
        },
      });
    } catch {
      return {
        success: true,
        data: {
          ok: false,
          code: "blocked_endpoint",
          message:
            "This storage endpoint is not allowed (private/internal addresses are blocked).",
        },
      };
    }
    const probe = await probeStorage({
      client,
      bucket: validated.bucket,
      organizationId,
      keyPrefix: validated.keyPrefix,
      provider: validated.provider,
      expectedRegion: validated.region,
    });
    if (!probe.ok) {
      return {
        success: true,
        data: {
          ok: false,
          code: probe.code,
          message: probe.message,
        },
      };
    }
    return { success: true, data: { ok: true } };
  },
  { minRole: "admin" },
);

export const testConnectedStorage = withActionAuthAndOrg<
  {
    organizationId: string;
  },
  | {
      ok: true;
    }
  | {
      ok: false;
      code: string;
      message: string;
    }
>(
  async (
    context: OrgActionContext,
    _params: {
      organizationId: string;
    },
  ): Promise<
    ActionOutcome<
      | {
          ok: true;
        }
      | {
          ok: false;
          code: string;
          message: string;
        }
    >
  > => {
    const organizationId = context.organization.id;
    try {
      await assertPrivateS3Write(organizationId);
    } catch (error) {
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Private S3 storage add-on is required to test external storage.",
      };
    }
    const org = await getOrgMetadata(organizationId);
    if (!org) {
      return {
        success: false,
        error: "Organization not found or access denied",
      };
    }
    const customer = parseCustomerStorage(org.metadata);
    if (!customer?.credentialId) {
      return {
        success: true,
        data: {
          ok: false,
          code: "not_connected",
          message:
            "This workspace is not connected to external object storage.",
        },
      };
    }
    const creds = await getStorageCreds({
      organizationId,
      credentialId: customer.credentialId,
    });
    if (!creds) {
      return {
        success: true,
        data: {
          ok: false,
          code: "missing_credentials",
          message:
            "Connected storage is configured, but credentials could not be loaded. Rotate credentials to fix.",
        },
      };
    }
    const provider = customer.provider ?? "aws_s3";
    const endpointRaw =
      !needsEndpoint(provider) && customer.endpoint.trim() === ""
        ? awsS3EndpointFromRegion(customer.region)
        : customer.endpoint;
    const endpoint = normalizeEndpoint(endpointRaw);
    let client: S3;
    try {
      client = await makeS3Client({
        provider,
        endpoint,
        bucket: customer.bucket,
        region: customer.region,
        forcePathStyle: customer.forcePathStyle,
        credentials: creds,
      });
    } catch {
      return {
        success: true,
        data: {
          ok: false,
          code: "blocked_endpoint",
          message:
            "This storage endpoint is not allowed (private/internal addresses are blocked).",
        },
      };
    }
    const probe = await probeStorage({
      client,
      bucket: customer.bucket,
      organizationId,
      keyPrefix: customer.keyPrefix ?? "hvelv/",
      provider,
      expectedRegion: customer.region,
      messages: {
        head: "We couldn't access this bucket with the stored credentials. Rotate credentials or verify permissions.",
        prefix:
          "Bucket access works, but we couldn't list the configured prefix. Check your prefix-scoped ListObjects permissions.",
        write:
          "Bucket listing works, but we couldn't write under the configured prefix. Check PutObject and DeleteObject on the Hvelv prefix.",
      },
    });
    if (!probe.ok) {
      return {
        success: true,
        data: {
          ok: false,
          code: probe.code,
          message: probe.message,
        },
      };
    }
    return { success: true, data: { ok: true } };
  },
  { minRole: "admin" },
);
/** Gated read for storage connection state. */
export const getConnectedStorageMeta = withActionAuthAndOrg<
  { organizationId: string },
  { meta: StorageMeta | null }
>(
  async (context, _params) => {
    const org = await getOrgMetadata(context.organization.id);
    return {
      success: true,
      data: {
        meta: org ? parseStorage(parseOrgMetadata(org.metadata)) : null,
      },
    };
  },
  { minRole: "admin" },
);
