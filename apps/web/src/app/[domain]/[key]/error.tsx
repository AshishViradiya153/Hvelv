"use client";

import { useEffect } from "react";

import { ViewerFileLoadError } from "@/features/viewer";

export default function CustomDomainViewError({
  error,
  retry,
}: {
  error: Error & { digest?: string | undefined };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Custom domain view error:", error, {
      boundary: "view-domain",
      digest: error.digest ?? "",
    });
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-4">
      <div className="max-w-[560px]">
        <ViewerFileLoadError kind="unexpected" onRetry={retry} />
      </div>
    </div>
  );
}
