"use client";

import { useEffect } from "react";

import { Button } from "@hvelv/ui/components/button";
import { AlertTriangle, RefreshCcw } from "@hvelv/ui/components/icons";

interface RouteErrorProps {
  error: Error & { digest?: string | undefined };
  retry: () => void;
  subject?: string | undefined;
}

export function RouteError({ error, retry, subject }: RouteErrorProps) {
  useEffect(() => {
    // Route boundaries are the only place these errors can be observed.
    console.error("Route error:", error, {
      boundary: subject ?? "route",
      digest: error.digest ?? "",
    });
  }, [error, subject]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="flex items-center gap-2">
        <AlertTriangle className="text-muted-foreground h-4 w-4" />
        {/* Error boundaries can render without an i18n context; keep copy plain. */}
        <div className="text-sm font-medium">
          {subject ? `Could not load ${subject}` : "Something went wrong"}
        </div>
      </div>
      <p className="text-muted-foreground max-w-[520px] text-xs leading-relaxed">
        An unexpected error stopped this from loading. Trying again usually
        fixes it.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        icon={<RefreshCcw className="h-4 w-4" />}
        onClick={retry}
        text="Try again"
      />
    </div>
  );
}
