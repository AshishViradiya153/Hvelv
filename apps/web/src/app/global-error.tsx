"use client";

import { useEffect } from "react";
import NextError from "next/error";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string | undefined };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled global error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <NextError statusCode={0} />
        <button type="button" onClick={retry}>
          Try again
        </button>
      </body>
    </html>
  );
}
