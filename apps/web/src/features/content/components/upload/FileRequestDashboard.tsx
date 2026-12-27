"use client";

import "@/styles/uppy.css";

import type Uppy from "@uppy/core";
import Dashboard from "@uppy/react/dashboard";

import { dashboardProps } from "@/hooks/upload/dashboardProps";
import type { UploadBody, UploadMeta } from "@/hooks/upload/uppyContext";
import { useUppyLocale } from "@/lib/utils/upload/uppyLocale";

type FileRequestDashboardProps = {
  uppy: Uppy<UploadMeta, UploadBody>;
  note: string;
  theme: "dark" | "light" | "auto";
  allowFolderUpload: boolean;
  uploadTitle: string;
};

export function FileRequestDashboard({
  uppy,
  note,
  theme,
  allowFolderUpload,
  uploadTitle,
}: FileRequestDashboardProps) {
  const fileManagerSelectionType = allowFolderUpload ? "both" : "files";
  const uppyLocale = useUppyLocale(uploadTitle, fileManagerSelectionType);

  return (
    <Dashboard
      {...dashboardProps({ fileManagerSelectionType })}
      uppy={uppy}
      note={note}
      theme={theme}
      locale={uppyLocale}
    />
  );
}
