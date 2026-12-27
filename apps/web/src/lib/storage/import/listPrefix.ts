import "server-only";

import { ListObjectsV2Command, type S3 } from "@aws-sdk/client-s3";

import { IMPORT_LIST_PAGE_SIZE } from "./limits";
import { fileNameFromKey, folderNameFromPrefix } from "./prefixes";

type ListedFolder = {
  key: string;
  name: string;
};

export type ListedFile = {
  key: string;
  name: string;
  size: number;
  lastModified: string | null;
  etag: string | null;
};

export async function listPrefixPage(args: {
  client: S3;
  bucket: string;
  prefix: string;
  continuationToken?: string | null | undefined;
  pageSize?: number | undefined;
  /** Keys under this prefix are Hvelv-owned and must not appear in the browser. */
  hidePrefix?: string | null | undefined;
}): Promise<{
  folders: ListedFolder[];
  files: ListedFile[];
  nextToken: string | null;
}> {
  const pageSize = args.pageSize ?? IMPORT_LIST_PAGE_SIZE;
  const result = await args.client.send(
    new ListObjectsV2Command({
      Bucket: args.bucket,
      Prefix: args.prefix,
      Delimiter: "/",
      MaxKeys: pageSize,
      ContinuationToken: args.continuationToken || undefined,
    }),
  );

  const hide = args.hidePrefix;
  const folders: ListedFolder[] = [];
  for (const common of result.CommonPrefixes ?? []) {
    const prefix = common.Prefix;
    if (!prefix) continue;
    if (hide && (prefix === hide || prefix.startsWith(hide))) continue;
    folders.push({
      key: prefix,
      name: folderNameFromPrefix(prefix),
    });
  }

  const files: ListedFile[] = [];
  for (const object of result.Contents ?? []) {
    const key = object.Key;
    if (!key || key.endsWith("/")) continue;
    if (hide && key.startsWith(hide)) continue;
    if (args.prefix && key === args.prefix) continue;
    files.push({
      key,
      name: fileNameFromKey(key),
      size: object.Size ?? 0,
      lastModified: object.LastModified
        ? object.LastModified.toISOString()
        : null,
      etag: object.ETag ?? null,
    });
  }

  return {
    folders,
    files,
    nextToken: result.IsTruncated
      ? (result.NextContinuationToken ?? null)
      : null,
  };
}

export async function listPrefixRecursive(args: {
  client: S3;
  bucket: string;
  prefix: string;
  hidePrefix?: string | null | undefined;
  maxObjects: number;
  /** Shared budget: listing stops once exhausted, so an oversized selection isn't fully enumerated. */
  budget?: { remaining: number } | undefined;
}): Promise<ListedFile[]> {
  const files: ListedFile[] = [];
  let token: string | undefined;
  const budget = args.budget ?? { remaining: args.maxObjects };
  let pages = 0;

  do {
    // A misbehaving endpoint can return truncated-but-tokenless (or
    // repeating-token) pages with zero contents forever; bound the walk.
    pages += 1;
    if (pages > 10_000) {
      throw new Error("Too many list pages while scanning the prefix");
    }
    const result = await args.client.send(
      new ListObjectsV2Command({
        Bucket: args.bucket,
        Prefix: args.prefix,
        MaxKeys: 1000,
        ContinuationToken: token,
      }),
    );

    for (const object of result.Contents ?? []) {
      if (budget.remaining <= 0) break;
      const key = object.Key;
      if (!key || key.endsWith("/")) continue;
      if (args.hidePrefix && key.startsWith(args.hidePrefix)) continue;
      budget.remaining -= 1;
      files.push({
        key,
        name: fileNameFromKey(key),
        size: object.Size ?? 0,
        lastModified: object.LastModified
          ? object.LastModified.toISOString()
          : null,
        etag: object.ETag ?? null,
      });
    }

    // Standalone guard so an oversized prefix is rejected even with no caller-level cap check.
    if (files.length > args.maxObjects) {
      throw new Error(
        `This selection has more than ${args.maxObjects} files. Narrow the folders and try again.`,
      );
    }

    if (budget.remaining <= 0) break;
    const nextToken = result.IsTruncated
      ? result.NextContinuationToken
      : undefined;
    if (result.IsTruncated && (!nextToken || nextToken === token)) {
      throw new Error("Malformed ListObjectsV2 pagination");
    }
    token = nextToken;
  } while (token);

  return files;
}
