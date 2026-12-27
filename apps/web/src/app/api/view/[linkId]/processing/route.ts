import { withAuth } from "@/features/auth/server";
import { handleProcessingStatus } from "@/lib/api/handlers/view/processing";

export const GET = withAuth(handleProcessingStatus, { scope: "public" });
