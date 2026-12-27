import "server-only";

import type { Readable } from "stream";
import {
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3,
} from "@aws-sdk/client-s3";
import { S3Store } from "@tus/s3-store";
import type { Upload } from "@tus/server";
import { LRUCache } from "lru-cache";

import { db, eq, inArray, sql } from "@hvelv/db";
import { document, DocumentVersion, page } from "@hvelv/db/schema";
import {
  createS3Client,
  isLocalhostDevEndpoint,
  isStorageProvider,
} from "@hvelv/object-storage";

import { getOrgMetadata } from "@/lib/api/organizationLookup";
import { orAll } from "@/lib/db/sqlPredicates";
import { indexKey } from "@/lib/storage/pdfSearchIndexKey";
import type { JsonObject } from "@/lib/types/jsonValue";
import { orgIdFromTusObjectKey } from "@/lib/utils/awsRegion";

import {
  assertSafeStorageEndpoint,
  createPinnedRequestHandler,
} from "./endpointSafety";
import { getOrgS3, type OrgS3 } from "./s3Client";
import { getS3StorageSettings } from "./s3Config";
import {
  HOSTED_DEFAULT_REGION,
  resolveRoute,
  targetFingerprint,
  targetFromMetadata,
  toTarget,
} from "./storageTarget";
import { getTusUploadOrg } from "./tusContext";
import { readTusTargets } from "./tusSize";

const DEFAULT_REGION = HOSTED_DEFAULT_REGION;
const PART_SIZE = 8 * 1024 * 1024;

/** Abandoned upload age for TUS expiry and the daily sweep. */
export const TUS_EXPIRATION_PERIOD_MS = 24 * 60 * 60 * 1000;

// Live uploads must expire (daily sweep is only a backstop). Compat:
// compatible backends 501 on x-amz-tagging — tags off, checksums
// WHEN_REQUIRED; @tus/s3-store expiration is date-based, never tag-based.
const TUS_STORE_OPTIONS = {
  partSize: PART_SIZE,
  expirationPeriodInMilliseconds: TUS_EXPIRATION_PERIOD_MS,
  useTags: false,
} as const;

/** SDK compat for raw (non-pinned) store clients; pinned ones get it via createS3Client. */
const TUS_S3_CLIENT_COMPAT = {
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
} as const;

/** TUS store that owns its S3 client; releases its sockets when evicted. */
class OwnedS3Store extends S3Store {
  dispose(): void {
    try {
      this.client.destroy();
    } catch {
      // Best-effort: the store is unreachable after eviction either way.
    }
  }
}

/** Pinned client must be set in the constructor - the store is immutable after.
 *  Its handler/agents are shared with the org S3 cache, so disposal leaves them alone. */
class PinnedClientS3Store extends OwnedS3Store {
  constructor(
    options: ConstructorParameters<typeof S3Store>[0],
    pinnedClient: S3,
  ) {
    super(options);
    this.client = pinnedClient;
  }

  override dispose(): void {}
}

/** One immutable S3Store per org:fingerprint; stale entries miss after rotate, TTL is a safety net. */
export class MultiRegionS3Store extends S3Store {
  private readonly storeByKey = new LRUCache<string, OwnedS3Store>({
    max: 2000,
    // Must outlive the longest transfer: eviction destroys the client's
    // sockets (same reasoning as the client cache in s3Client). Fingerprint
    // keying + invalidateForOrganization handle staleness, not this TTL.
    ttl: 60 * 60 * 1000,
    ttlAutopurge: true,
    updateAgeOnGet: true,
    dispose: (store) => store.dispose(),
  });
  /** Create-time stamped targets by object key (string-id ops resolution). */
  private readonly stampedByKey = new Map<
    string,
    ReturnType<typeof targetFromMetadata> & object
  >();

  constructor() {
    // Hosted env is normally present; never crash module load over the
    // fallback store — org-routed stores are built lazily per upload.
    let defaultConfig: ReturnType<typeof getS3StorageSettings>;
    try {
      defaultConfig = getS3StorageSettings(DEFAULT_REGION);
    } catch {
      defaultConfig = {
        bucket: "unused",
        region: DEFAULT_REGION,
        accessKeyId: "unused",
        secretAccessKey: "unused",
      };
    }

    super({
      ...TUS_STORE_OPTIONS,
      s3ClientConfig: {
        bucket: defaultConfig.bucket,
        region: defaultConfig.region,
        credentials: {
          accessKeyId: defaultConfig.accessKeyId,
          secretAccessKey: defaultConfig.secretAccessKey,
        },
        ...TUS_S3_CLIENT_COMPAT,
      },
    });

    MultiRegionS3Store.instances.add(this);
  }

  private defaultStoreInstance: S3Store | null = null;

  private get defaultStore(): S3Store {
    if (!this.defaultStoreInstance) {
      this.defaultStoreInstance = this.createStoreForConfig(this.defaultConfig);
    }
    return this.defaultStoreInstance;
  }

  private get defaultConfig() {
    return getS3StorageSettings(DEFAULT_REGION);
  }

  private async resolveOrganizationMetadata(
    organizationId: string,
  ): Promise<string | JsonObject | null> {
    const snap = getTusUploadOrg();
    if (snap?.organizationId === organizationId) {
      if (snap.organizationMetadata !== undefined) {
        return snap.organizationMetadata ?? null;
      }
    }

    const organization = await getOrgMetadata(organizationId);
    if (!organization) {
      throw new Error(`Organization not found: ${organizationId}`);
    }
    return organization.metadata ?? null;
  }

  private extractOrganizationId(
    uploadIdOrUpload: string | Upload,
  ): string | null {
    if (typeof uploadIdOrUpload === "string") {
      return orgIdFromTusObjectKey(uploadIdOrUpload);
    }
    const metadata = uploadIdOrUpload.metadata || {};
    const fromMetadata =
      typeof metadata["organizationId"] === "string"
        ? metadata["organizationId"]
        : null;
    return fromMetadata || orgIdFromTusObjectKey(uploadIdOrUpload.id);
  }

  private async getStoreForUpload(
    uploadIdOrUpload: string | Upload,
  ): Promise<S3Store> {
    const organizationId = this.extractOrganizationId(uploadIdOrUpload);
    if (!organizationId) {
      return this.defaultStore;
    }

    // Pin to the create-time stamped target (metadata, else Redis stamp):
    // a mid-upload destination change fails at finish verification
    // instead of scattering parts across two buckets.
    let stampedTarget =
      typeof uploadIdOrUpload === "string"
        ? (this.stampedByKey.get(uploadIdOrUpload) ?? null)
        : targetFromMetadata(uploadIdOrUpload.metadata);
    if (typeof uploadIdOrUpload === "string" && !stampedTarget) {
      try {
        const stamped = (await readTusTargets([uploadIdOrUpload])).get(
          uploadIdOrUpload,
        );
        stampedTarget = stamped
          ? (targetFromMetadata({ storageTarget: stamped }) ?? null)
          : null;
        if (stampedTarget) {
          if (this.stampedByKey.size > 10_000) this.stampedByKey.clear();
          this.stampedByKey.set(uploadIdOrUpload, stampedTarget);
        }
      } catch {
        stampedTarget = null;
      }
    }
    let target: ReturnType<typeof toTarget>;
    if (stampedTarget) {
      target = stampedTarget;
    } else {
      // TUS snapshot if present; else one org-metadata read.
      const metadata = await this.resolveOrganizationMetadata(organizationId);
      const filePath =
        typeof uploadIdOrUpload === "string"
          ? uploadIdOrUpload
          : uploadIdOrUpload.id;
      const route = resolveRoute({
        organizationId,
        organizationMetadata: metadata,
        filePath,
      });
      target = toTarget(route);
    }
    const cacheKey = `${organizationId}:${targetFingerprint(target)}`;

    const cached = this.storeByKey.get(cacheKey);
    if (cached) return cached;

    const bundle = await getOrgS3(organizationId, undefined, { target });
    const store = this.createStoreForBundle(bundle);
    this.storeByKey.set(cacheKey, store);
    return store;
  }

  private createStoreForBundle(bundle: OrgS3): OwnedS3Store {
    return this.createStoreForConfig(bundle.config, bundle.client);
  }

  private createStoreForConfig(
    config: {
      bucket: string;
      region: string;
      accessKeyId: string;
      secretAccessKey: string;
      endpoint?: string | undefined;
      forcePathStyle?: boolean | undefined;
    },
    pinnedClient?: S3,
  ): OwnedS3Store {
    const options = {
      ...TUS_STORE_OPTIONS,
      s3ClientConfig: {
        bucket: config.bucket,
        region: config.region,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        ...TUS_S3_CLIENT_COMPAT,
        ...(config.endpoint != null ? { endpoint: config.endpoint } : {}),
        ...(config.forcePathStyle != null
          ? { forcePathStyle: config.forcePathStyle }
          : {}),
      },
    };

    // Customer: reuse SSRF-pinned client (set before store is shared).
    if (pinnedClient) {
      return new PinnedClientS3Store(options, pinnedClient);
    }
    return new OwnedS3Store(options);
  }

  // Per-upload ops route to the org store; capability flags stay here.

  override async create(upload: Upload): Promise<Upload> {
    const store = await this.getStoreForUpload(upload);
    return store.create(upload);
  }

  override async read(id: string): Promise<Readable> {
    const store = await this.getStoreForUpload(id);
    return store.read(id);
  }

  override async write(
    stream: Readable,
    id: string,
    offset: number,
  ): Promise<number> {
    const store = await this.getStoreForUpload(id);
    return store.write(stream, id, offset);
  }

  override async getUpload(id: string): Promise<Upload> {
    const store = await this.getStoreForUpload(id);
    return store.getUpload(id);
  }

  override async remove(id: string): Promise<void> {
    const store = await this.getStoreForUpload(id);
    return store.remove(id);
  }

  override async declareUploadLength(
    id: string,
    length: number,
  ): Promise<void> {
    const store = await this.getStoreForUpload(id);
    return store.declareUploadLength(id, length);
  }

  override async deleteExpired(): Promise<number> {
    const stores = [...this.storeByKey.values(), this.defaultStore];
    const results = await Promise.allSettled(
      stores.map((store) => store.deleteExpired()),
    );
    return results.reduce(
      (sum, result) => sum + (result.status === "fulfilled" ? result.value : 0),
      0,
    );
  }

  /** Best-effort eviction; fingerprints already miss stale entries. */
  static invalidateForOrganization(organizationId: string): void {
    const prefix = `${organizationId}:`;
    for (const store of MultiRegionS3Store.instances) {
      for (const key of [...store.storeByKey.keys()]) {
        if (key.startsWith(prefix)) store.storeByKey.delete(key);
      }
    }
  }

  /** Process-local routers, so static invalidation can reach them. */
  private static instances = new Set<MultiRegionS3Store>();
}

export type TusSweepSettings = {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint?: string | null | undefined;
  forcePathStyle?: boolean | null | undefined;
  provider?: string | undefined;
  /** Customer bucket scope: only our `orgId/hvelv/` prefix may be swept. */
  prefix?: string | undefined;
};

async function buildS3Client(config: TusSweepSettings): Promise<S3> {
  const endpoint = config.endpoint ?? undefined;
  const isCustomer = endpoint != null;
  const provider =
    config.provider && isStorageProvider(config.provider)
      ? config.provider
      : "aws_s3";
  const forcePathStyle = config.forcePathStyle ?? undefined;
  // Same pinning as runtime traffic: a tenant endpoint DNS must not be
  // able to rebind between validation and the sweep's signed requests.
  const requestHandler = isCustomer
    ? createPinnedRequestHandler(
        endpoint,
        await assertSafeStorageEndpoint({ provider, endpoint }),
        { allowLoopback: isLocalhostDevEndpoint(provider, endpoint) },
      )
    : undefined;
  return createS3Client(
    endpoint != null
      ? {
          kind: "customer_s3_compatible",
          provider,
          bucket: config.bucket,
          signingRegion: config.region,
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
          endpoint,
          ...(forcePathStyle != null ? { forcePathStyle } : {}),
        }
      : {
          kind: "hosted_aws",
          provider: "aws_s3",
          bucket: config.bucket,
          signingRegion: config.region,
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
          hostedAwsDocumentRegion: config.region,
          ...(forcePathStyle != null ? { forcePathStyle } : {}),
        },
    { requestHandler },
  );
}

const COMPLETED_ORPHAN_GRACE_MS = 48 * 60 * 60 * 1000;
const ORPHAN_SWEEP_MAX_PAGES = 2000;

/** Completed TUS objects nobody adopted (tab closed between finish and create) are orphaned
 * forever — multipart expiry never sees them. Delete prefix keys no DB row references. */
type SweepTargetStamp = {
  bucket: string;
  endpoint?: string | null | undefined;
  region?: string | null | undefined;
};

/** A stamped row only protects keys in its own bucket/endpoint/region; unstamped legacy
 * rows fail safe (protect everywhere) so live objects are never deleted. */
function stampMatchesSweepTarget(
  stamp: {
    bucket: string | null;
    endpoint: string | null;
    region: string | null;
  },
  target: SweepTargetStamp,
): boolean {
  if (!stamp.bucket) return true;
  if (stamp.bucket !== target.bucket) return false;
  if ((stamp.endpoint ?? null) !== (target.endpoint ?? null)) return false;
  if (target.region && stamp.region && stamp.region !== target.region) {
    return false;
  }
  return true;
}

async function sweepCompletedOrphanUploads(
  client: S3,
  bucket: string,
  prefix: string,
  target: SweepTargetStamp = { bucket },
): Promise<number> {
  const now = Date.now();
  let deleted = 0;
  let continuationToken: string | undefined;
  let isTruncated = true;
  let pages = 0;

  while (isTruncated) {
    pages += 1;
    if (pages > ORPHAN_SWEEP_MAX_PAGES) {
      console.warn("[tus-sweep] Completed-object sweep page cap reached", {
        bucket,
        prefix,
      });
      break;
    }
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
        MaxKeys: 1000,
      }),
    );
    const candidates = (res.Contents ?? []).flatMap((obj) =>
      obj.Key &&
      obj.LastModified &&
      now - obj.LastModified.getTime() > COMPLETED_ORPHAN_GRACE_MS &&
      !obj.Key.endsWith(".info") &&
      !obj.Key.endsWith(".part")
        ? [obj.Key]
        : [],
    );

    for (let i = 0; i < candidates.length; i += 500) {
      const keys = candidates.slice(i, i + 500);
      // Search-index objects live next to page images; protect them via
      // their page rows (prefix lookup per candidate dir).
      const indexDirs = keys
        .filter((key) => key.endsWith("/search/index.json.gz"))
        .map((key) => key.slice(0, -"/search/index.json.gz".length));
      const [versions, uploads, archives, docRows, pageRows, indexPageRows] =
        await Promise.all([
          db.query.DocumentVersion.findMany({
            columns: {
              originalFilePath: true,
              transcodedFilePath: true,
              convertedPdfPath: true,
              bucket: true,
              endpoint: true,
              region: true,
            },
            where: {
              RAW: (t) =>
                orAll(
                  inArray(t.originalFilePath, keys),
                  inArray(t.transcodedFilePath, keys),
                  inArray(t.convertedPdfPath, keys),
                ),
            },
          }),
          db.query.Upload.findMany({
            columns: { key: true },
            where: { key: { in: keys } },
          }),
          db.query.BulkDownloadArchive.findMany({
            columns: {
              zipKey: true,
              bucket: true,
              endpoint: true,
              region: true,
            },
            where: { zipKey: { in: keys } },
          }),
          // Doc-level originals (unstamped: fail-safe protect everywhere).
          db
            .select({ originalFilePath: document.originalFilePath })
            .from(document)
            .where(inArray(document.originalFilePath, keys)),
          // Page images are referenced ONLY by page rows — without this the
          // sweep deletes every processed PDF's pages after 48h. Joined to
          // their version for stamp matching.
          db
            .select({
              originalPath: page.originalPath,
              bucket: DocumentVersion.bucket,
              endpoint: DocumentVersion.endpoint,
              region: DocumentVersion.region,
            })
            .from(page)
            .innerJoin(
              DocumentVersion,
              eq(page.documentVersionId, DocumentVersion.id),
            )
            .where(inArray(page.originalPath, keys)),
          indexDirs.length > 0
            ? db
                .select({
                  originalPath: page.originalPath,
                  bucket: DocumentVersion.bucket,
                  endpoint: DocumentVersion.endpoint,
                  region: DocumentVersion.region,
                })
                .from(page)
                .innerJoin(
                  DocumentVersion,
                  eq(page.documentVersionId, DocumentVersion.id),
                )
                .where(
                  orAll(
                    ...indexDirs.map(
                      (dir) =>
                        sql`${page.originalPath} LIKE ${`${dir.replaceAll("%", "\\%").replaceAll("_", "\\_")}/pages/%`} ESCAPE '\\'`,
                    ),
                  ),
                )
            : Promise.resolve([]),
        ]);
      const referenced = new Set<string>();
      for (const v of versions) {
        if (!stampMatchesSweepTarget(v, target)) continue;
        if (v.originalFilePath) referenced.add(v.originalFilePath);
        if (v.transcodedFilePath) referenced.add(v.transcodedFilePath);
        if (v.convertedPdfPath) referenced.add(v.convertedPdfPath);
      }
      for (const u of uploads) referenced.add(u.key);
      for (const a of archives) {
        if (a.zipKey && stampMatchesSweepTarget(a, target)) {
          referenced.add(a.zipKey);
        }
      }
      for (const d of docRows) {
        if (d.originalFilePath) referenced.add(d.originalFilePath);
      }
      for (const p of pageRows) {
        if (p.originalPath && stampMatchesSweepTarget(p, target)) {
          referenced.add(p.originalPath);
        }
      }
      for (const p of indexPageRows) {
        if (!p.originalPath || !stampMatchesSweepTarget(p, target)) continue;
        const derived = indexKey(p.originalPath);
        if (derived) referenced.add(derived);
      }
      const orphans = keys.filter((key) => !referenced.has(key));
      for (let j = 0; j < orphans.length; j += 1000) {
        const res2 = await client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: {
              Objects: orphans.slice(j, j + 1000).map((Key) => ({ Key })),
            },
          }),
        );
        deleted += res2.Deleted?.length ?? 0;
      }
    }

    isTruncated = Boolean(res.IsTruncated);
    if (isTruncated) {
      if (
        !res.NextContinuationToken ||
        res.NextContinuationToken === continuationToken
      ) {
        throw new Error("Malformed ListObjectsV2 pagination while sweeping");
      }
      continuationToken = res.NextContinuationToken;
    }
  }

  return deleted;
}

/** Prefix-bounded deleteExpired: list only this prefix, delete expired and abort multipart uploads. */
async function sweepExpiredPrefix(
  config: TusSweepSettings,
  prefix: string,
): Promise<number> {
  const client = await buildS3Client(config);
  const bucket = config.bucket;
  const now = Date.now();
  let deleted = 0;
  let keyMarker: string | undefined;
  let uploadIdMarker: string | undefined;
  let isTruncated = true;
  let pages = 0;

  while (isTruncated) {
    // A customer-controlled endpoint can keep returning IsTruncated; bound
    // the walk and require marker progress (same guard as claimUpload).
    pages += 1;
    if (pages > 10_000) {
      throw new Error("Too many ListMultipartUploads pages while sweeping");
    }
    const list = await client.listMultipartUploads({
      Bucket: bucket,
      Prefix: prefix,
      KeyMarker: keyMarker,
      UploadIdMarker: uploadIdMarker,
    });
    const expired = (list.Uploads ?? []).filter(
      (upload) =>
        upload.Initiated &&
        now > upload.Initiated.getTime() + TUS_EXPIRATION_PERIOD_MS,
    );
    const objects = expired.flatMap((upload) => [
      { Key: `${upload.Key}.info` },
      { Key: `${upload.Key}.part` },
    ]);
    for (let i = 0; i < objects.length; i += 1000) {
      const res = await client.deleteObjects({
        Bucket: bucket,
        Delete: { Objects: objects.slice(i, i + 1000) },
      });
      deleted += res.Deleted?.length ?? 0;
    }
    for (let i = 0; i < expired.length; i += 5) {
      await Promise.allSettled(
        expired.slice(i, i + 5).map(async (upload) => {
          try {
            await client.abortMultipartUpload({
              Bucket: bucket,
              Key: upload.Key,
              UploadId: upload.UploadId,
            });
          } catch (error) {
            console.error("[tus-sweep] abortMultipartUpload failed", {
              key: upload.Key,
              error,
            });
          }
        }),
      );
    }
    isTruncated = Boolean(list.IsTruncated);
    if (isTruncated) {
      const nextKey = list.NextKeyMarker;
      const nextUpload = list.NextUploadIdMarker;
      if (
        (nextKey == null && nextUpload == null) ||
        (nextKey === keyMarker && nextUpload === uploadIdMarker)
      ) {
        throw new Error("Malformed ListMultipartUploads pagination");
      }
      keyMarker = nextKey;
      uploadIdMarker = nextUpload;
    }
  }

  deleted += await sweepCompletedOrphanUploads(client, bucket, prefix, {
    bucket,
    endpoint: config.endpoint ?? null,
    region: config.region,
  });

  return deleted;
}

/** Delete expired TUS objects via a throwaway store. */
export async function deleteExpiredTusUploads(
  config: TusSweepSettings,
): Promise<number> {
  if (config.prefix) {
    return sweepExpiredPrefix(config, config.prefix);
  }

  const client = await buildS3Client(config);

  const store = new PinnedClientS3Store(
    {
      ...TUS_STORE_OPTIONS,
      s3ClientConfig: {
        bucket: config.bucket,
        region: config.region,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        ...(config.endpoint != null ? { endpoint: config.endpoint } : {}),
        ...(config.forcePathStyle != null
          ? { forcePathStyle: config.forcePathStyle }
          : {}),
      },
    },
    client,
  );

  const expired = await store.deleteExpired();
  const orphans = await sweepCompletedOrphanUploads(client, config.bucket, "", {
    bucket: config.bucket,
    endpoint: config.endpoint ?? null,
    region: config.region,
  });
  return expired + orphans;
}
