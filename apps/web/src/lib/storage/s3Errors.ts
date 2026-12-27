import { ApiError } from "@/lib/api/errors";

function s3Code(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  if ("Code" in error && typeof error.Code === "string") {
    return error.Code;
  }
  if ("name" in error && typeof error.name === "string") {
    return error.name;
  }
  return undefined;
}

export function toApiErrorFromS3(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (!error || typeof error !== "object") {
    return new ApiError({
      code: "internal_server_error",
      message: "Failed to read file from storage",
    });
  }

  const code = s3Code(error);

  switch (code) {
    case "NoSuchKey":
    case "NotFound":
      return new ApiError({
        code: "not_found",
        message: "File not found in storage",
      });
    case "AccessDenied":
      return new ApiError({
        code: "forbidden",
        message: "Storage access denied. Check connected storage permissions.",
      });
    case "InvalidRange":
      return new ApiError({
        code: "bad_request",
        message: "Invalid byte range",
      });
    case undefined:
    default:
      return new ApiError({
        code: "internal_server_error",
        message: "Failed to read file from storage",
      });
  }
}
