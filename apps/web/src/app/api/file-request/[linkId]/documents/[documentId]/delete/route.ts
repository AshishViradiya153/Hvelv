import { withAuth } from "@/features/auth/server";
import { handleDeleteOwnedDocument } from "@/lib/api/handlers/file-request/deleteDocument";

export const POST = withAuth(handleDeleteOwnedDocument, { scope: "public" });
