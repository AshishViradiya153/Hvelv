import { createKey, listKeys, withAuth } from "@/features/auth/server";

export const GET = withAuth(listKeys, {
  scope: "org",
  minRole: "admin",
});
export const POST = withAuth(createKey, {
  scope: "org",
  minRole: "admin",
  requireIdempotencyKey: true,
});
