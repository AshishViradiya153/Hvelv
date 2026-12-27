import type { StorageProvider } from "./providers.js";

export type { StorageProvider } from "./providers.js";

/** AWS SDK v3 S3 profile: the org's bytes live in `bucket` at keys stored in the DB. */
export type ResolvedStorage =
  | {
      kind: "hosted_aws";
      bucket: string;
      signingRegion: string;
      accessKeyId: string;
      secretAccessKey: string;
      hostedAwsDocumentRegion: string;
      provider: "aws_s3";
      endpoint?: undefined;
      forcePathStyle?: boolean | undefined;
      keyPrefix?: string | undefined;
    }
  | {
      kind: "customer_s3_compatible";
      bucket: string;
      signingRegion: string;
      accessKeyId: string;
      secretAccessKey: string;
      provider: StorageProvider;
      endpoint: string;
      forcePathStyle?: boolean | undefined;
      keyPrefix?: string | undefined;
      hostedAwsDocumentRegion?: undefined;
    };

export type StorageTarget =
  | {
      kind: "hosted_aws";
      bucket: string;
      region: string;
    }
  | {
      kind: "customer_s3_compatible";
      provider: StorageProvider;
      endpoint: string;
      bucket: string;
      region: string;
      credentialId: string;
      forcePathStyle?: boolean;
      keyPrefix?: string;
    };

export type CustomerStorageV1 = {
  v: 1;
  provider?: StorageProvider | undefined;
  endpoint: string;
  bucket: string;
  region: string;
  credentialId: string;
  forcePathStyle?: boolean | undefined;
  keyPrefix?: string | undefined;
};

export const CUSTOMER_STORAGE_META_KEY = "customerObjectStorage";
