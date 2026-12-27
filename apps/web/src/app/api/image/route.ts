import "server-only";

import { withAuth } from "@/features/auth/server";
import { handleGetImageProxy } from "@/lib/api/handlers/image/getImage";

export const GET = withAuth(handleGetImageProxy, { scope: "public" });
