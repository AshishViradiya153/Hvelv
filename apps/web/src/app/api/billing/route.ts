/* @license Enterprise */

import { withAuth } from "@/features/auth/server";
import { getBilling } from "@/lib/api/handlers/billing/handlers";

export const GET = withAuth(getBilling, { scope: "org" });
