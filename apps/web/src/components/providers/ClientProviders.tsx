"use client";

import "@/lib/validation/zodUserErrors";

import * as React from "react";
import type { Messages } from "@lingui/core";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ErrorBoundary } from "react-error-boundary";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { TooltipProvider } from "@hvelv/ui/components/tooltip";

import { SessionProvider } from "@/features/auth/hooks/useSessionContext";

import {
  GlobalErrorBootstrap,
  GlobalErrorBoundary,
} from "../globalErrorBoundaryState";
import { NetworkStatus } from "../queryError";
import { ClientCacheScope } from "./ClientCacheScope";
import { LinguiClientProvider } from "./LinguiClientProvider";
import { QueryProvider } from "./QueryProvider";

function logError(error: unknown, info: React.ErrorInfo) {
  console.error("Global error boundary caught an error:", error, info);
}

export function ClientProviders({
  children,
  lingui,
  nonce,
  initialSession,
}: {
  children: React.ReactNode;
  lingui: { locale: AppLocale; messages: Messages };
  nonce?: string | undefined;
  initialSession?: React.ComponentProps<
    typeof SessionProvider
  >["initialSession"];
}) {
  return (
    <ErrorBoundary FallbackComponent={GlobalErrorBootstrap} onError={logError}>
      <QueryProvider>
        <NextThemesProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          storageKey="theme"
          themes={["light", "dark", "system"]}
          {...(nonce ? { nonce } : {})}
        >
          <LinguiClientProvider
            initialLocale={lingui.locale}
            initialMessages={lingui.messages}
          >
            <SessionProvider initialSession={initialSession}>
              <ClientCacheScope>
                <ErrorBoundary
                  FallbackComponent={GlobalErrorBoundary}
                  onError={logError}
                >
                  <TooltipProvider delayDuration={0}>
                    <NuqsAdapter>{children}</NuqsAdapter>
                    <NetworkStatus />
                  </TooltipProvider>
                </ErrorBoundary>
              </ClientCacheScope>
            </SessionProvider>
          </LinguiClientProvider>
        </NextThemesProvider>
      </QueryProvider>
    </ErrorBoundary>
  );
}
