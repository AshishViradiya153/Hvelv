import { withAuth } from "@/features/auth/server";
import { handleMintAccessToken } from "@/lib/api/handlers/view/agreementAccessToken";

export const POST = withAuth(handleMintAccessToken, {
  scope: "public",
});
