import { withAuth } from "@/features/auth/server";
import { handleNotionPage } from "@/lib/api/handlers/notion/page";

export const POST = withAuth(handleNotionPage, { scope: "public" });
