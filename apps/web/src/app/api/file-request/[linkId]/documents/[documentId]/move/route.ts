import { withAuth } from "@/features/auth/server";
import { handleMoveOwnedDocument } from "@/lib/api/handlers/file-request/moveDocument";

export const POST = withAuth(handleMoveOwnedDocument, { scope: "public" });
