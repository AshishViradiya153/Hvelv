import { withAuth } from "@/features/auth/server";
import { listRequests } from "@/lib/api/handlers/file-request/requests";

export const GET = withAuth(listRequests, { scope: "public" });
