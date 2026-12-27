"use client";

import dynamic from "next/dynamic";

export const LazyNotionDialog = dynamic(
  () => import("./NotionDialog").then((m) => ({ default: m.NotionDialog })),
  { ssr: false },
);
