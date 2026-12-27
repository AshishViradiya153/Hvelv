import { withAuth } from "@/features/auth/server";
import { getProgressToken } from "@/lib/api/handlers/progress-token/handlers";

export const GET = withAuth(getProgressToken, { scope: "user" });
