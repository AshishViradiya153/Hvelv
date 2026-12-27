import { withAuth } from "@/features/auth/server";
import { handleRemintAssetToken } from "@/lib/api/handlers/view/assetToken";

export const POST = withAuth(handleRemintAssetToken, { scope: "public" });
