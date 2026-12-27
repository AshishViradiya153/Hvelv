"use client";

import dynamic from "next/dynamic";

export const LazyLinkDialog = dynamic(
  () => import("./LinkDialog").then((m) => ({ default: m.LinkDialog })),
  { ssr: false },
);
