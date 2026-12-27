import "server-only";

import { withAuth } from "@/features/auth/server";
import { handleFolderDownload } from "@/lib/api/handlers/links/download/folderDownload";

export const maxDuration = 300;
export const POST = withAuth(handleFolderDownload, { scope: "public" });
