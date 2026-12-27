import { withAuth } from "@/features/auth/server";
import { handleViewPage } from "@/lib/api/handlers/view/page";

export const maxDuration = 300;

export const GET = withAuth(handleViewPage, { scope: "public" });
