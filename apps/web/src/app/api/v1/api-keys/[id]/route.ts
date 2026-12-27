import { deleteKey, getKey, patchKey, withAuth } from "@/features/auth/server";

export const GET = withAuth(getKey, {
  scope: "org",
  minRole: "admin",
});
export const PATCH = withAuth(patchKey, {
  scope: "org",
  minRole: "admin",
});
export const DELETE = withAuth(deleteKey, {
  scope: "org",
  minRole: "admin",
});
