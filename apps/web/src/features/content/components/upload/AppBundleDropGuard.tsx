"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { collectAppBundles } from "@/lib/utils/upload/appBundle";

/** Blocks macOS bundle drops; asks user to zip first. */
export function AppBundleDropGuard({ children }: { children: ReactNode }) {
  const { t } = useLingui();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const handleDrop = (event: DragEvent) => {
      const bundles = collectAppBundles(event.dataTransfer);
      if (bundles.length === 0) return;

      event.preventDefault();
      event.stopPropagation();

      const bundleNames = bundles.join(", ");
      const verb = bundles.length > 1 ? "are" : "is";
      toast.error(
        t`${bundleNames} ${verb} a macOS app bundle and can't be uploaded directly. Zip it first (right-click → Compress), then upload the archive.`,
      );
    };

    el.addEventListener("drop", handleDrop, true);
    return () => {
      el.removeEventListener("drop", handleDrop, true);
    };
  }, [t]);

  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}
