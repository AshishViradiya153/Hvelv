import type { ReactNode } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Logo } from "@hvelv/ui/components/logo";

import { EmailCard, LayoutClient } from "@/features/auth";
import { getServerSession } from "@/features/auth/server";
import { generateRouteMetadata } from "@/lib/i18n/routeMetadataI18n.server";

export const metadata: Metadata = generateRouteMetadata("/welcome");

export const dynamic = "force-dynamic";

export default async function WelcomeLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Defense in depth: the proxy gate is cookie-shape only; verify the
  // session server-side like the dashboard layout does.
  const session = await getServerSession();
  if (!session?.user) redirect("/log-in");
  return (
    <div className="bg-background relative isolate min-h-screen w-full">
      <EmailCard />
      <Logo absolute />
      <main id="main-content" tabIndex={-1}>
        <LayoutClient>{children}</LayoutClient>
      </main>
    </div>
  );
}
