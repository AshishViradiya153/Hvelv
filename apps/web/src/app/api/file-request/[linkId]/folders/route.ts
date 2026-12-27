import { withAuth } from "@/features/auth/server";
import { handleFileRequestFolders } from "@/lib/api/handlers/file-request/folders";

export const GET = withAuth(handleFileRequestFolders, { scope: "public" });
export const POST = withAuth(handleFileRequestFolders, { scope: "public" });
