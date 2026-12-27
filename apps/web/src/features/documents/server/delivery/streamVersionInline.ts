import "server-only";

import type { NextRequest } from "next/server";

import { servedVersionLabel } from "@/features/documents/shared/delivery/servedVersionLabel";
import type { S3Options } from "@/lib/storage/s3Client";
import { streamS3 } from "@/lib/storage/streamS3";
import {
  targetForVersionRow,
  versionS3Key,
  type VersionRow,
} from "@/lib/storage/versionKey";

type StreamVersionOptions = {
  request: NextRequest;
  organizationId: string;
  version: VersionRow & {
    originalFileName?: string | null | undefined;
    contentType?: string | null | undefined;
    convertedPdfPath?: string | null | undefined;
  };
  docName: string;
  fallbackMime: string;
  fallbackName: string;
  s3Options?: S3Options | undefined;
  cacheControl?: string | undefined;
};

export function streamVersionInline(opts: StreamVersionOptions) {
  const label = servedVersionLabel({
    type: opts.version.type,
    contentType: opts.version.contentType ?? null,
    originalFileName: opts.version.originalFileName,
    transcodedFilePath: opts.version.transcodedFilePath,
    originalFilePath: opts.version.originalFilePath,
    convertedPdfPath: opts.version.convertedPdfPath,
    docName: opts.docName,
    fallbackName: opts.fallbackName,
    fallbackMime: opts.fallbackMime,
  });

  const stampedTarget = targetForVersionRow(opts.version);
  return streamS3({
    organizationId: opts.organizationId,
    key: versionS3Key(opts.version, opts.organizationId),
    s3Options: {
      ...(opts.s3Options ?? {}),
      ...(stampedTarget ? { target: stampedTarget } : {}),
    },
    range: opts.request.headers.get("range"),
    ifNoneMatch: opts.request.headers.get("if-none-match"),
    ifRange: opts.request.headers.get("if-range"),
    mime: label.mime,
    disposition: "inline",
    fileName: label.fileName,
    cacheControl: opts.cacheControl,
  });
}
