import { withAuth } from "@/features/auth/server";
import { listOrganizations } from "@/lib/api/handlers/organizations/handlers";

export const GET = withAuth(listOrganizations, { scope: "user" });
