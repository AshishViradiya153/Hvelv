import { withAuth } from "@/features/auth/server";
import { getUserPreferences } from "@/lib/api/handlers/user/preferences/handlers";

export const GET = withAuth(getUserPreferences, { scope: "user" });
