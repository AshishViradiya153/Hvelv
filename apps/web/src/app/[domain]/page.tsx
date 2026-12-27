import { resolveCustomDomain } from "@/features/organization/server";

import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { msg } from "@lingui/core/macro";

import { PUBLIC_LANDING_URL } from "@hvelv/shared/lib/brand";
import { normalizeDomain } from "@hvelv/shared/lib/domain";
import { Logo } from "@hvelv/ui/components/logo";

import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import {
  isRegistrableDomain,
  validateRedirectUrl,
} from "@/lib/utils/customDomainUtils";

interface PageProps {
  params: Promise<{ domain: string }>;
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  const { domain } = params;

  const normalizedDomain = normalizeDomain(domain);
  const appName = process.env["NEXT_PUBLIC_APP_NAME"] || "Hvelv";
  const tr = await serverMsgTranslator();

  return {
    title: normalizedDomain,
    description: tr(msg`{normalizedDomain} is a custom domain on {appName}`, {
      normalizedDomain,
      appName,
    }),
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function CustomDomainPlaceholderPage(props: PageProps) {
  const params = await props.params;
  const { domain } = params;

  if (!domain) {
    notFound();
  }

  const normalizedDomain = normalizeDomain(domain);

  if (!isRegistrableDomain(normalizedDomain)) {
    notFound();
  }

  const domainRecord = await resolveCustomDomain(normalizedDomain);

  if (!domainRecord) {
    notFound();
  }

  const validatedNotFoundUrl = validateRedirectUrl(domainRecord.notFoundUrl);
  if (validatedNotFoundUrl) {
    redirect(validatedNotFoundUrl);
  }

  const appName = process.env["NEXT_PUBLIC_APP_NAME"] || "Hvelv";
  const tr = await serverMsgTranslator();

  return (
    <div className="bg-background relative isolate min-h-svh w-full select-none">
      <Logo absolute href={PUBLIC_LANDING_URL} />

      <div className="relative z-1 flex min-h-svh flex-col items-center justify-center px-6 py-28">
        <div className="flex w-full max-w-md flex-col items-center text-center">
          <p className="text-muted-foreground mb-5 text-xs font-medium tracking-widest uppercase">
            {tr(msg`Custom domain`)}
          </p>
          <h1 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl">
            {normalizedDomain}
          </h1>
          <p className="text-muted-foreground mt-4 text-base leading-relaxed sm:text-lg">
            {tr(
              msg`This domain is connected to {appName}. Open a shared link to view documents, or visit {appName} to learn more.`,
              { appName },
            )}
          </p>
          <Link
            href={PUBLIC_LANDING_URL}
            className="text-primary hover:text-primary/90 mt-8 text-sm font-medium underline-offset-4 hover:underline"
          >
            {tr(msg`Visit {appName}`, { appName })}
          </Link>
        </div>
      </div>
    </div>
  );
}
