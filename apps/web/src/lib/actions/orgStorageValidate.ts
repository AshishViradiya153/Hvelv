import { z } from "zod";

import {
  assertProviderEndpoint,
  isValidKeyPrefix,
  needsEndpoint,
} from "@hvelv/object-storage";

import { providerSchema } from "@/lib/storage/customerMeta";
import { isAwsRegionString } from "@/lib/utils/awsRegion";

export function validateStorageEndpoint(args: {
  provider: z.infer<typeof providerSchema>;
  endpoint: string;
  ctx: z.RefinementCtx;
}): void {
  const { provider, endpoint, ctx } = args;
  if (needsEndpoint(provider)) {
    if (!endpoint) {
      ctx.addIssue({
        code: "custom",
        path: ["endpoint"],
        message: "Endpoint is required",
      });
      return;
    }
  }
  if (endpoint) {
    const parsed = z
      .url({ error: "Enter a valid endpoint URL" })
      .safeParse(endpoint);
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        path: ["endpoint"],
        message: "Enter a valid endpoint URL",
      });
      return;
    }
  }
  if (endpoint) {
    try {
      assertProviderEndpoint({ provider, endpoint });
    } catch (e: unknown) {
      ctx.addIssue({
        code: "custom",
        path: ["endpoint"],
        message: e instanceof Error ? e.message : "Invalid endpoint",
      });
    }
  }
}
/** Signing-region rules per provider (endpoint host selects the place for
 * region-agnostic providers; these three families sign with their own). */
export function validateAwsS3Region(args: {
  provider: z.infer<typeof providerSchema>;
  region: string;
  ctx: z.RefinementCtx;
}): void {
  const { provider, region, ctx } = args;
  const issue = (message: string) =>
    ctx.addIssue({ code: "custom", path: ["region"], message });
  switch (provider) {
    case "aws_s3":
      if (!isAwsRegionString(region)) {
        issue("Enter a valid AWS region (e.g. us-east-1)");
      }
      return;
    case "cloudflare_r2":
      if (region !== "auto") issue('R2 signing region must be "auto"');
      return;
    case "hetzner":
      if (region !== "eu-central-1") {
        issue('Hetzner signing region must be "eu-central-1"');
      }
      return;
    case "backblaze":
      if (!/^[a-z]{2}-[a-z]+-\d{3}$/.test(region)) {
        issue("Enter the B2 bucket region (e.g. us-west-004)");
      }
      return;
    case "scaleway":
      if (!/^[a-z]{2}-[a-z]+$/.test(region)) {
        issue("Enter the Scaleway region matching your endpoint (e.g. fr-par)");
      }
      return;
    case "digitalocean_spaces":
    case "linode":
    case "minio":
    case "vultr":
    case "wasabi":
    default:
      return;
  }
}
/** DNS-compatible bucket names only: virtual-hosted addressing breaks on
 * underscores/uppercase (wildcard TLS), and IP-shaped names are invalid. */
export function validateBucketName(value: string, ctx: z.RefinementCtx): void {
  const valid =
    /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(value) &&
    !value.includes("..") &&
    !/^\d+\.\d+\.\d+\.\d+$/.test(value) &&
    !value.startsWith("xn--");
  if (!valid) {
    ctx.addIssue({
      code: "custom",
      path: ["bucket"],
      message:
        "Bucket name must be 3–63 lowercase letters, numbers, dots or hyphens (no underscores)",
    });
  }
}
/** Prefix must match what `parseCustomerStorage` accepts (no silent hosted fallback). */
export function validateKeyPrefix(value: string, ctx: z.RefinementCtx): void {
  if (!isValidKeyPrefix(value)) {
    ctx.addIssue({
      code: "custom",
      path: ["keyPrefix"],
      message: "Prefix may only contain letters, numbers, _ - and /",
    });
  }
}
