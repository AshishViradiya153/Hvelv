/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { postPrivateS3Preview } from "@/lib/api/handlers/billing/handlers";

export const POST = withAuth(postPrivateS3Preview, {
  scope: "org",
  minRole: "admin",
});
