import { withAuth } from "@/features/auth/server";
import { handleRenameOwnedDocument } from "@/lib/api/handlers/file-request/renameDocument";

export const POST = withAuth(handleRenameOwnedDocument, { scope: "public" });
