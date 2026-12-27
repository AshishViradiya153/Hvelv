"use client";

import { useEffect } from "react";

import { ViewerFileLoadError } from "@/features/viewer";

export default function ViewError({
  error,
  retry,
}: {
  error: Error & { digest?: string | undefined };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("View route error:", error, {
      boundary: "view",
      digest: error.digest ?? "",
    });
  }, [error]);

  return (
    <div className="flex min-h-svh flex-col items-center justify-center p-4">
      <div className="max-w-[560px]">
        <ViewerFileLoadError kind="unexpected" onRetry={retry} />
      </div>
    </div>
  );
}
