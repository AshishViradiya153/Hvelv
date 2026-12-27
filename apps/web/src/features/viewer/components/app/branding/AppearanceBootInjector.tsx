"use client";

import * as React from "react";
import { useServerInsertedHTML } from "next/navigation";

export function AppearanceBootInjector({
  code,
  nonce,
}: {
  code: string;
  nonce?: string | undefined;
}) {
  const injected = React.useRef(false);
  useServerInsertedHTML(() => {
    if (injected.current) return null;
    injected.current = true;
    return <script nonce={nonce} dangerouslySetInnerHTML={{ __html: code }} />;
  });
  return null;
}
