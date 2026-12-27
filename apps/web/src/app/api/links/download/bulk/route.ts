import "server-only";

import { withAuth } from "@/features/auth/server";
import { handlePostBulkDownload } from "@/lib/api/handlers/links/download/bulkDownload";

export const maxDuration = 300;
export const POST = withAuth(handlePostBulkDownload, { scope: "public" });
