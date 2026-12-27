import { withAuth } from "@/features/auth/server";
import { openTaskLink } from "@/lib/api/handlers/file-request/requestOpen";

export const POST = withAuth(openTaskLink, { scope: "public" });
