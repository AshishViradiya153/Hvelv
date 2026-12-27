/* @license Enterprise */
"use client";

import { useCallback, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import { ScrollArea } from "@hvelv/ui/components/scrollArea";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { copyToClipboard } from "@hvelv/ui/lib/utils";

import { CURL_EXAMPLE, PAYLOAD_EXAMPLE, VERIFY_CODE } from "./codeExamples";
import { BeforeYouStart } from "./sections/BeforeYouStart";
import { ClosingSteps } from "./sections/ClosingSteps";
import { PayloadTestSteps } from "./sections/PayloadTestSteps";
import { SignatureSteps } from "./sections/SignatureSteps";

type CopyKey = "verify" | "payload" | "curl";

export function SetupGuide({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLingui();
  const [copying, setCopying] = useState<Partial<Record<CopyKey, boolean>>>({});

  const copySnippet = useCallback(
    (key: CopyKey, text: string) => {
      setCopying((prev) => ({ ...prev, [key]: true }));
      copyToClipboard(
        text,
        () => {
          toast.success(t`Copied to clipboard`);
          setCopying((prev) => ({ ...prev, [key]: false }));
        },
        () => {
          toast.error(t`Failed to copy`);
          setCopying((prev) => ({ ...prev, [key]: false }));
        },
      );
    },
    [t],
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <ResizableSheetContent
        side="right"
        storageKey="webhook-setup-sheet-width"
        defaultWidth={672}
        minWidth={420}
      >
        <SheetHeader>
          <SheetTitle>
            <Trans>Set up webhooks</Trans>
          </SheetTitle>
          <SheetDescription>
            <Trans>
              Create an endpoint, choose events, add a secret, verify
              signatures, and test deliveries.
            </Trans>
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
          <div className="space-y-6 text-sm">
            <BeforeYouStart />

            <SignatureSteps
              isCopying={Boolean(copying.verify)}
              onCopy={() => copySnippet("verify", VERIFY_CODE)}
            />

            <PayloadTestSteps
              copyingPayload={Boolean(copying.payload)}
              onCopyPayload={() => copySnippet("payload", PAYLOAD_EXAMPLE)}
              copyingCurl={Boolean(copying.curl)}
              onCopyCurl={() => copySnippet("curl", CURL_EXAMPLE)}
            />

            <ClosingSteps />
          </div>
        </ScrollArea>
      </ResizableSheetContent>
    </Sheet>
  );
}
