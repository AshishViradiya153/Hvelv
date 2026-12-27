import { withAuth } from "@/features/auth/server";
import { handleRenameViewerFolder } from "@/lib/api/handlers/file-request/folderRename";

export const POST = withAuth(handleRenameViewerFolder, { scope: "public" });
