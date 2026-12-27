import { withAuth } from "@/features/auth/server";
import { listUploads } from "@/lib/api/handlers/file-request/myUploads";

export const GET = withAuth(listUploads, { scope: "public" });
