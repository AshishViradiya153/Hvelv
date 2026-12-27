/* @license Enterprise */

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { useLingui } from "@lingui/react/macro";

import {
  STORAGE_PROVIDERS,
  type StorageProvider,
} from "@hvelv/object-storage/shared";

type Tr = ReturnType<typeof useLingui>["t"];

type HelpLink = { label: string; href: string };

export type StorageProviderGuide = {
  label: string;
  endpointEx: string;
  endpointFmt: string;
  regionHint: string;
  bucketWhere: string;
  keysWhere: string;
  permissionsWhere: string;
  corsWhere: string;
  policyDocLabel: string;
  /** Empty for aws_s3; otherwise explains the AWS-shaped JSON. */
  policyShapeNote: string;
  setupTips: string[];
  helpLinks: HelpLink[];
  showPathStyle: boolean;
};

type RawHelpLink = { label: MessageDescriptor; href: string };

type RawGuide = {
  label: MessageDescriptor;
  endpointEx: string;
  endpointFmt: string | MessageDescriptor;
  regionHint: MessageDescriptor;
  bucketWhere: MessageDescriptor;
  keysWhere: MessageDescriptor;
  permissionsWhere: MessageDescriptor;
  corsWhere: MessageDescriptor;
  policyDocLabel: MessageDescriptor;
  policyShapeNote: MessageDescriptor | "";
  setupTips: readonly MessageDescriptor[];
  helpLinks: RawHelpLink[];
  showPathStyle: boolean;
};

function resolveFmt(fmt: string | MessageDescriptor, tr: Tr): string {
  return typeof fmt === "string" ? fmt : tr(fmt);
}

function toGuide(raw: RawGuide, tr: Tr): StorageProviderGuide {
  return {
    label: tr(raw.label),
    endpointEx: raw.endpointEx,
    endpointFmt: resolveFmt(raw.endpointFmt, tr),
    regionHint: tr(raw.regionHint),
    bucketWhere: tr(raw.bucketWhere),
    keysWhere: tr(raw.keysWhere),
    permissionsWhere: tr(raw.permissionsWhere),
    corsWhere: tr(raw.corsWhere),
    policyDocLabel: tr(raw.policyDocLabel),
    policyShapeNote: raw.policyShapeNote === "" ? "" : tr(raw.policyShapeNote),
    setupTips: raw.setupTips.map((tip) => tr(tip)),
    helpLinks: raw.helpLinks.map((l) => ({
      label: tr(l.label),
      href: l.href,
    })),
    showPathStyle: raw.showPathStyle,
  };
}

const PROVIDER_UI = {
  aws_s3: {
    label: msg`Amazon S3`,
    endpointEx: "",
    endpointFmt: msg`Leave Endpoint empty for AWS S3`,
    regionHint: msg`Signing region for the S3 API.`,
    bucketWhere: msg`AWS Console → S3 → Buckets`,
    keysWhere: msg`AWS Console → IAM → Users → Security credentials`,
    permissionsWhere: msg`AWS Console → IAM → Users → [user] → Permissions → Add permissions`,
    corsWhere: msg`AWS Console → S3 → [bucket] → Permissions → Cross-origin resource sharing (CORS)`,
    policyDocLabel: msg`IAM policy`,
    policyShapeNote: "" as const,
    setupTips: [
      msg`ListBucket must be restricted with an s3:prefix condition on your Hvelv prefix.`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`Create an S3 bucket`,
        href: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/creating-bucket.html",
      },
      {
        label: msg`Create IAM access keys`,
        href: "https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_access-keys.html",
      },
      {
        label: msg`Amazon S3 example bucket policies`,
        href: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/example-bucket-policies.html",
      },
      {
        label: msg`S3 condition keys (s3:prefix for ListBucket)`,
        href: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/amazon-s3-policy-keys.html",
      },
      {
        label: msg`S3 actions/resources/condition keys (IAM reference)`,
        href: "https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazons3.html",
      },
    ],
  },
  cloudflare_r2: {
    label: msg`Cloudflare R2`,
    endpointEx: "https://<accountid>.r2.cloudflarestorage.com",
    endpointFmt: msg`Format: https://<accountid>.r2.cloudflarestorage.com`,
    regionHint: msg`Use region "auto" for R2 S3 API.`,
    bucketWhere: msg`Cloudflare Dashboard → R2 → Buckets`,
    keysWhere: msg`Cloudflare Dashboard → R2 → S3 API → Manage API tokens`,
    permissionsWhere: msg`Cloudflare Dashboard → R2 → S3 API → Manage API tokens (scope to bucket)`,
    corsWhere: msg`Cloudflare Dashboard → R2 → [bucket] → Settings → CORS policy`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Use signing region "auto" - required for R2 S3 API.`,
      msg`When creating an S3 API token, grant Object Read & Write for your bucket only.`,
      msg`R2 tokens are scoped per bucket, not per prefix — anyone holding this token can read or delete the whole bucket, so keep it secret and rotate it like a password.`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`R2 S3 API getting started`,
        href: "https://developers.cloudflare.com/r2/get-started/s3/",
      },
      {
        label: msg`Create an R2 bucket`,
        href: "https://developers.cloudflare.com/r2/buckets/",
      },
      {
        label: msg`R2 S3 API compatibility`,
        href: "https://developers.cloudflare.com/r2/api/s3/api/",
      },
      {
        label: msg`R2 S3 API tokens (access keys)`,
        href: "https://developers.cloudflare.com/r2/data-access/s3-api/tokens/",
      },
    ],
  },
  digitalocean_spaces: {
    label: msg`DigitalOcean Spaces`,
    endpointEx: "https://nyc3.digitaloceanspaces.com",
    endpointFmt: msg`Format: https://<region>.digitaloceanspaces.com (example: https://nyc3.digitaloceanspaces.com)`,
    regionHint: msg`Most SDKs use region "us-east-1" (endpoint selects the DC).`,
    bucketWhere: msg`DigitalOcean Control Panel → Spaces → Create a Space`,
    keysWhere: msg`DigitalOcean Control Panel → API → Spaces access keys`,
    permissionsWhere: msg`DigitalOcean Control Panel → API → Spaces access keys (scoped to your Space)`,
    corsWhere: msg`DigitalOcean Control Panel → Spaces → [space] → Settings → CORS Configurations`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Use signing region "us-east-1" - the endpoint hostname selects the datacenter.`,
      msg`Spaces keys scope to a Space, not a prefix — anyone holding this key can access the whole Space.`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`Create a Space (bucket)`,
        href: "https://docs.digitalocean.com/products/spaces/how-to/create/",
      },
      {
        label: msg`Manage Spaces access keys`,
        href: "https://docs.digitalocean.com/products/spaces/how-to/manage-access/",
      },
      {
        label: msg`Use Spaces with AWS S3 SDKs`,
        href: "https://docs.digitalocean.com/products/spaces/how-to/use-aws-sdks/",
      },
      {
        label: msg`Spaces S3 compatibility`,
        href: "https://docs.digitalocean.com/products/spaces/reference/s3-compatibility/",
      },
      {
        label: msg`Spaces API reference (S3-compatible)`,
        href: "https://docs.digitalocean.com/reference/api/spaces/",
      },
    ],
  },
  minio: {
    label: msg`MinIO`,
    endpointEx: "https://minio.example.com",
    endpointFmt: msg`Format: https://minio.example.com`,
    regionHint: msg`Use the region configured in MinIO (often "us-east-1").`,
    bucketWhere: msg`MinIO Console → Buckets`,
    keysWhere: msg`MinIO Console → Access Keys (or Users/Policies)`,
    permissionsWhere: msg`MinIO Console → Identity → Policies (attach to access key user)`,
    corsWhere: msg`MinIO Console → Buckets → [bucket] → Access Rules`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Enable path-style addressing unless your MinIO install uses virtual-hosted buckets.`,
      msg`For local dev, http://localhost is allowed; production must use HTTPS.`,
    ],
    showPathStyle: true,
    helpLinks: [
      {
        label: msg`MinIO bucket basics`,
        href: "https://min.io/docs/minio/linux/administration/bucket-management.html",
      },
      {
        label: msg`MinIO access keys (users and policies)`,
        href: "https://min.io/docs/minio/linux/administration/identity-access-management.html",
      },
      {
        label: msg`MinIO object management (path vs virtual-host style)`,
        href: "https://min.io/docs/minio/linux/administration/object-management.html",
      },
      {
        label: msg`MinIO documentation`,
        href: "https://min.io/docs/",
      },
    ],
  },
  backblaze: {
    label: msg`Backblaze B2`,
    endpointEx: "https://s3.us-west-004.backblazeb2.com",
    endpointFmt: msg`Format: https://s3.<region>.backblazeb2.com (example: https://s3.us-west-004.backblazeb2.com)`,
    regionHint: msg`Use the B2 bucket region (example: us-west-004).`,
    bucketWhere: msg`Backblaze Console → B2 Cloud Storage → Buckets`,
    keysWhere: msg`Backblaze Console → Application Keys`,
    permissionsWhere: msg`Backblaze Console → Application Keys (restrict to bucket and prefix at creation)`,
    corsWhere: msg`Backblaze Console → Buckets → [bucket] → CORS rules`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Create an application key scoped to your bucket; optionally set a file name prefix to match Hvelv.`,
      msg`Use the S3-compatible endpoint for your bucket region (not the native B2 API endpoint).`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`B2 S3-compatible API`,
        href: "https://www.backblaze.com/docs/cloud-storage-s3-compatible-api",
      },
      {
        label: msg`Use AWS SDK with B2`,
        href: "https://www.backblaze.com/docs/cloud-storage-use-the-aws-sdk-for-javascript-v3-with-backblaze-b2",
      },
      {
        label: msg`B2 application keys`,
        href: "https://www.backblaze.com/docs/cloud-storage-create-and-manage-app-keys",
      },
      {
        label: msg`Enable CORS on B2`,
        href: "https://www.backblaze.com/docs/cloud-storage-enable-cors-with-the-s3-compatible-api",
      },
    ],
  },
  wasabi: {
    label: msg`Wasabi`,
    endpointEx: "https://s3.us-east-1.wasabisys.com",
    endpointFmt: msg`Format: https://s3.<region>.wasabisys.com (example: https://s3.us-east-1.wasabisys.com)`,
    regionHint: msg`Use the Wasabi region that matches your endpoint.`,
    bucketWhere: msg`Wasabi Console → Buckets`,
    keysWhere: msg`Wasabi Console → Access Keys`,
    permissionsWhere: msg`Wasabi Console → Policies (attach to sub-user or access key)`,
    corsWhere: msg`Wasabi Console → Buckets → [bucket] → CORS`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Endpoint region must match your bucket region (e.g. s3.us-east-1.wasabisys.com).`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`Wasabi S3 API reference`,
        href: "https://docs.wasabi.com/apidocs/wasabi-api",
      },
      {
        label: msg`AWS SDK for JavaScript with Wasabi`,
        href: "https://docs.wasabi.com/docs/aws-sdk-for-javascript-with-wasabi",
      },
      {
        label: msg`Wasabi access keys`,
        href: "https://docs.wasabi.com/docs/creating-a-new-access-key",
      },
      {
        label: msg`Presigned URLs with Wasabi`,
        href: "https://docs.wasabi.com/docs/how-do-i-generate-pre-signed-urls-for-temporary-access-with-wasabi",
      },
    ],
  },
  linode: {
    label: msg`Linode Object Storage`,
    endpointEx: "https://us-east-1.linodeobjects.com",
    endpointFmt: msg`Format: https://<cluster>.linodeobjects.com (example: https://us-east-1.linodeobjects.com)`,
    regionHint: msg`Most SDKs use region "us-east-1" (endpoint selects the cluster).`,
    bucketWhere: msg`Akamai Cloud Manager → Object Storage → Buckets`,
    keysWhere: msg`Akamai Cloud Manager → Object Storage → Access Keys`,
    permissionsWhere: msg`Akamai Cloud Manager → Object Storage → Access Keys (per-bucket keys)`,
    corsWhere: msg`Akamai Cloud Manager → Object Storage → [bucket] → CORS`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Use signing region "us-east-1" - the endpoint hostname selects the cluster.`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`Akamai Object Storage docs`,
        href: "https://techdocs.akamai.com/cloud-computing/docs/object-storage",
      },
      {
        label: msg`Use Object Storage with AWS SDKs`,
        href: "https://techdocs.akamai.com/cloud-computing/docs/object-storage#amazon-s3-compatible",
      },
      {
        label: msg`Manage Object Storage access keys`,
        href: "https://techdocs.akamai.com/cloud-computing/docs/manage-access-keys",
      },
    ],
  },
  vultr: {
    label: msg`Vultr Object Storage`,
    endpointEx: "https://ewr1.vultrobjects.com",
    endpointFmt: msg`Format: https://<location>.vultrobjects.com (example: https://ewr1.vultrobjects.com)`,
    regionHint: msg`Most SDKs use region "us-east-1" (endpoint selects the location).`,
    bucketWhere: msg`Vultr Customer Portal → Object Storage`,
    keysWhere: msg`Vultr Customer Portal → Object Storage → S3 credentials`,
    permissionsWhere: msg`Vultr Customer Portal → Object Storage → S3 credentials`,
    corsWhere: msg`Vultr Customer Portal → Object Storage → [bucket] → Settings → CORS`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Use signing region "us-east-1" - the endpoint hostname selects the location.`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`Vultr Object Storage`,
        href: "https://docs.vultr.com/products/storage/object-storage",
      },
      {
        label: msg`Manage S3 credentials`,
        href: "https://docs.vultr.com/products/storage/object-storage/management/manage-credentials",
      },
      {
        label: msg`Use Vultr Object Storage with PHP`,
        href: "https://docs.vultr.com/how-to-use-vultr-object-storage-with-php",
      },
    ],
  },
  scaleway: {
    label: msg`Scaleway Object Storage`,
    endpointEx: "https://s3.fr-par.scw.cloud",
    endpointFmt: msg`Format: https://s3.<region>.scw.cloud (example: https://s3.fr-par.scw.cloud)`,
    regionHint: msg`Use the Scaleway region that matches your endpoint (example: fr-par).`,
    bucketWhere: msg`Scaleway Console → Object Storage → Buckets`,
    keysWhere: msg`Scaleway Console → IAM → API keys`,
    permissionsWhere: msg`Scaleway Console → IAM → Policies (or bucket policy on your bucket)`,
    corsWhere: msg`Scaleway Console → Object Storage → [bucket] → CORS`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Signing region must match your endpoint (e.g. fr-par for s3.fr-par.scw.cloud).`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`Scaleway Object Storage`,
        href: "https://www.scaleway.com/en/docs/object-storage/",
      },
      {
        label: msg`Create and manage access keys`,
        href: "https://www.scaleway.com/en/docs/iam/how-to/create-api-keys/",
      },
      {
        label: msg`Object Storage API`,
        href: "https://www.scaleway.com/en/docs/object-storage/api-cli/using-object-storage-api/",
      },
    ],
  },
  hetzner: {
    label: msg`Hetzner Object Storage`,
    endpointEx: "https://fsn1.your-objectstorage.com",
    endpointFmt: msg`Format: https://<location>.your-objectstorage.com (example: https://fsn1.your-objectstorage.com)`,
    regionHint: msg`Use eu-central-1 for signing (endpoint selects the location).`,
    bucketWhere: msg`Hetzner Console → Object Storage → Buckets`,
    keysWhere: msg`Hetzner Console → Object Storage → S3 credentials`,
    permissionsWhere: msg`Hetzner Console → Object Storage → S3 credentials`,
    corsWhere: msg`Hetzner Console → Object Storage → [bucket] → CORS`,
    policyDocLabel: msg`Access policy example (S3-compatible)`,
    policyShapeNote: msg`This JSON uses AWS IAM shape (arn:aws:s3). Map ListBucket / GetObject / PutObject / DeleteObject / AbortMultipartUpload to the equivalent on this provider.`,
    setupTips: [
      msg`Always use signing region "eu-central-1" - even when your bucket is in another location.`,
    ],
    showPathStyle: false,
    helpLinks: [
      {
        label: msg`Hetzner Object Storage overview`,
        href: "https://docs.hetzner.com/storage/object-storage/overview/",
      },
      {
        label: msg`Using libraries (AWS SDK)`,
        href: "https://docs.hetzner.com/storage/object-storage/getting-started/using-libraries/",
      },
      {
        label: msg`Create S3 credentials`,
        href: "https://docs.hetzner.com/storage/object-storage/getting-started/generating-s3-keys/",
      },
    ],
  },
} as const satisfies Record<StorageProvider, RawGuide>;

function label(provider: StorageProvider, tr: Tr): string {
  return tr(PROVIDER_UI[provider].label);
}

export function storageProviderOptions(tr: Tr) {
  return STORAGE_PROVIDERS.map((value) => ({
    value,
    label: label(value, tr),
  }));
}

export function storageProviderGuide(
  provider: StorageProvider,
  tr: Tr,
): StorageProviderGuide {
  return toGuide(PROVIDER_UI[provider], tr);
}
