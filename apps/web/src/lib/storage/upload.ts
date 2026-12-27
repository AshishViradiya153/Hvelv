import "server-only";

import { Readable } from "node:stream";
import { Upload } from "@aws-sdk/lib-storage";

import type { StorageTarget } from "@hvelv/object-storage";

import { withSse } from "@/lib/storage/s3Client";

import { getOrgS3 } from "./s3Client";
import { assertOrgObjectKey } from "./s3Key";

export async function uploadStreamToS3({
  filePath,
  readStream,
  contentType,
  organizationId,
  target,
}: {
  filePath: string;
  readStream: Readable;
  contentType: string;
  organizationId: string;
  /** Stamped destination (beside the source version); wins over routing. */
  target?: StorageTarget | undefined;
}): Promise<void> {
  assertOrgObjectKey(organizationId, filePath);
  const { client, config } = await getOrgS3(
    organizationId,
    filePath,
    target ? { target } : {},
  );

  const upload = new Upload({
    client,
    params: withSse(
      {
        Bucket: config.bucket,
        Key: filePath,
        Body: readStream,
        ContentType: contentType,
      },
      config,
    ),
    leavePartsOnError: false,
  });

  await upload.done();
}
