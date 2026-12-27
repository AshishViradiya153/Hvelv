import { withAuth } from "@/features/auth/server";
import { handleUploadNotify } from "@/lib/api/handlers/file-request/uploadNotify";

export const POST = withAuth(handleUploadNotify, { scope: "public" });
