"use client";

import { RouteError } from "@/components/common/RouteError";

export default function DataroomError({
  error,
  retry,
}: {
  error: Error & { digest?: string | undefined };
  retry: () => void;
}) {
  return <RouteError error={error} retry={retry} subject="dataroom" />;
}
