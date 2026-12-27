import "server-only";

import { withAuth } from "@/features/auth/server";
import { handleLinkDownloadRequest } from "@/lib/api/handlers/links/download/linkDownload";

export const maxDuration = 300;
export const POST = withAuth(handleLinkDownloadRequest, { scope: "public" });
