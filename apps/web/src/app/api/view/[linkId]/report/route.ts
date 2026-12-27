import { withAuth } from "@/features/auth/server";
import { handleViewerReport } from "@/lib/api/handlers/view/report";

export const POST = withAuth(handleViewerReport, {
  scope: "public",
  maxBodyBytes: 16_384,
});
