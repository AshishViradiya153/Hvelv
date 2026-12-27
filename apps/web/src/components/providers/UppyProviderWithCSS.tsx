"use client";

import * as React from "react";

import { UppyProvider } from "@/hooks/upload/useUppy";

export function UppyProviderWithCSS({
  children,
}: {
  children: React.ReactNode;
}) {
  return <UppyProvider>{children}</UppyProvider>;
}
