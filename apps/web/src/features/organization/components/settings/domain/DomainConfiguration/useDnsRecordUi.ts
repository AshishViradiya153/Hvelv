"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { copyToClipboard } from "@hvelv/ui/lib/utils";

export type DnsRecordType = "A" | "CNAME";

export function useDnsRecordUi(initialRecordType: DnsRecordType) {
  const { t } = useLingui();
  const [copied, setCopied] = useState<string | null>(null);
  const [recordType, setRecordType] =
    useState<DnsRecordType>(initialRecordType);
  const copiedTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimeout.current) clearTimeout(copiedTimeout.current);
    },
    [],
  );

  const handleCopyRecord = useCallback(
    (text: string, label: string) => {
      copyToClipboard(
        text,
        () => {
          setCopied(label);
          toast.success(t`Copied to clipboard`);
          if (copiedTimeout.current) clearTimeout(copiedTimeout.current);
          copiedTimeout.current = setTimeout(() => setCopied(null), 2000);
        },
        () => toast.error(t`Failed to copy`),
      );
    },
    [t],
  );

  return { recordType, setRecordType, copied, handleCopyRecord };
}
