import "server-only";

import { withAuth } from "@/features/auth/server";
import { uploadIndex } from "@/lib/api/handlers/links/index-file/uploadIndex";

export const maxDuration = 60;
export const POST = withAuth(uploadIndex, { scope: "public" });
