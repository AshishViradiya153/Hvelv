"use client";

import type { ReactNode } from "react";

type TabPanelProps = {
  activeTab: string;
  overview: ReactNode;
  analytics: ReactNode;
  versions: ReactNode;
  permissions: ReactNode;
  activity?: ReactNode | undefined;
  fallback: ReactNode;
};

export function TabPanel({
  activeTab,
  overview,
  analytics,
  versions,
  permissions,
  activity,
  fallback,
}: TabPanelProps) {
  if (activeTab === "overview") return overview;
  if (activeTab === "analytics") return analytics;
  if (activeTab === "versions") return versions;
  if (activeTab === "permissions") return permissions;
  if (activeTab === "activity") return activity ?? fallback;
  return fallback;
}
