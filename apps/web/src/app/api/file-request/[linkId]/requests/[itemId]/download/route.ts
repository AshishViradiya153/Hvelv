import { withAuth } from "@/features/auth/server";
import { downloadRequest } from "@/lib/api/handlers/file-request/requestDownload";

export const POST = withAuth(downloadRequest, { scope: "public" });
