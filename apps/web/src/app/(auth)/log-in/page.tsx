import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { isAuthRoutePath, safeReturnToParam } from "@/features/auth";
import { getServerSession } from "@/features/auth/server";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

import { LogInClient } from "./LogInClient";

export const metadata: Metadata = generateRouteMetadata("/log-in");

export const dynamic = "force-dynamic";

type SearchParams = Record<string, string | string[] | undefined>;

export default async function LogInPage({
  searchParams,
}: {
  searchParams?: Promise<SearchParams> | undefined;
}) {
  const session = await getServerSession();
  if (session?.user) {
    const urlParams = searchParams ? await searchParams : undefined;
    const raw = urlParams?.["returnTo"];
    const returnTo = safeReturnToParam(
      Array.isArray(raw) ? raw[0] : (raw ?? null),
    );
    if (returnTo && !isAuthRoutePath(returnTo)) {
      redirect(returnTo);
    }
    redirect("/");
  }

  return (
    <Suspense fallback={null}>
      <LogInClient />
    </Suspense>
  );
}
