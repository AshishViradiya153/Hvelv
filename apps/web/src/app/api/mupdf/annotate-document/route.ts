import "server-only";

import type { NextRequest } from "next/server";

import { handlePost } from "@/lib/api/handlers/mupdf/annotate";

export const maxDuration = 300;

export async function POST(request: NextRequest) {
  return handlePost(request);
}
