/* @license Enterprise */

/** IAM: write scoped to Hvelv prefix; scan (List+Get) opt-in, no Put/Delete. */
export function buildStorageIamPolicy(args: {
  bucket: string;
  writePrefix: string;
  scanPrefixes?: string[] | undefined;
}): Record<string, unknown> {
  const bucket = args.bucket.trim() || "<bucket>";
  const writePrefix = args.writePrefix;
  const scanPrefixes = args.scanPrefixes ?? [];
  const wholeBucket = scanPrefixes.includes("");

  const statements: Array<Record<string, unknown>> = [
    {
      Sid: "HvelvListWritePrefix",
      Effect: "Allow",
      Action: ["s3:ListBucket"],
      Resource: [`arn:aws:s3:::${bucket}`],
      Condition: {
        StringLike: {
          "s3:prefix": [`${writePrefix}*`],
        },
      },
    },
    {
      Sid: "HvelvWritePrefixObjects",
      Effect: "Allow",
      Action: [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject",
        "s3:AbortMultipartUpload",
        "s3:ListMultipartUploadParts",
      ],
      Resource: [`arn:aws:s3:::${bucket}/${writePrefix}*`],
    },
    {
      // Daily TUS sweep lists/aborts expired multipart uploads under the
      // write prefix only.
      Sid: "HvelvListMultipartUploads",
      Effect: "Allow",
      Action: ["s3:ListBucketMultipartUploads"],
      Resource: [`arn:aws:s3:::${bucket}`],
      Condition: {
        StringLike: {
          "s3:prefix": [`${writePrefix}*`],
        },
      },
    },
  ];

  if (scanPrefixes.length > 0) {
    if (wholeBucket) {
      statements.push({
        Sid: "HvelvListBucketForImport",
        Effect: "Allow",
        Action: ["s3:ListBucket"],
        Resource: [`arn:aws:s3:::${bucket}`],
      });
      statements.push({
        Sid: "HvelvGetExistingObjectsForImport",
        Effect: "Allow",
        Action: ["s3:GetObject"],
        Resource: [`arn:aws:s3:::${bucket}/*`],
      });
    } else {
      statements.push({
        Sid: "HvelvListScanPrefixesForImport",
        Effect: "Allow",
        Action: ["s3:ListBucket"],
        Resource: [`arn:aws:s3:::${bucket}`],
        Condition: {
          StringLike: {
            "s3:prefix": scanPrefixes.map((prefix) => `${prefix}*`),
          },
        },
      });
      statements.push({
        Sid: "HvelvGetScanPrefixObjectsForImport",
        Effect: "Allow",
        Action: ["s3:GetObject"],
        Resource: scanPrefixes.map(
          (prefix) => `arn:aws:s3:::${bucket}/${prefix}*`,
        ),
      });
    }
  }

  return {
    Version: "2012-10-17",
    Statement: statements,
  };
}
