"use client";

import type { ReactNode } from "react";

import { PageTimeChartSection } from "./PageTimeChartSection";

interface AuthSplitLayoutProps {
  children: React.ReactNode;
}

export function AuthSplitLayout({ children }: AuthSplitLayoutProps) {
  return (
    <>
      <div className="relative z-1 flex min-h-screen w-full items-center justify-center overflow-visible p-4">
        <div className="w-full overflow-visible md:grid md:grid-cols-[1.35fr_1fr]">
          <div className="relative hidden md:block">
            <PageTimeChartSection fullHeight className="h-full" />
          </div>
          <div className="relative flex items-center justify-center overflow-visible px-6 py-10 md:px-10 md:py-12">
            <div className="relative z-1 w-full">{children}</div>
          </div>
        </div>
      </div>
    </>
  );
}

export function AuthVerifyPageShell({ children }: { children: ReactNode }) {
  return (
    <AuthSplitLayout>
      <div className="mx-auto w-full max-w-sm">{children}</div>
    </AuthSplitLayout>
  );
}
