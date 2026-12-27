import { withAuth } from "@/features/auth/server";
import { handleDeleteViewerFolder } from "@/lib/api/handlers/file-request/folderDelete";

export const POST = withAuth(handleDeleteViewerFolder, { scope: "public" });
