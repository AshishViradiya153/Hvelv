import { withAuth } from "@/features/auth/server";
import { handleGetPdfSearch } from "@/lib/api/handlers/view/pdfSearch";

export const GET = withAuth(handleGetPdfSearch, { scope: "public" });
