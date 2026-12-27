import { withAuth } from "@/features/auth/server";
import { handleViewAgreementPage } from "@/lib/api/handlers/view/agreementPage";

export const maxDuration = 300;

export const GET = withAuth(handleViewAgreementPage, { scope: "public" });
