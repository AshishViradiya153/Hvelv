/* @license Enterprise */
"use client";

import { useMemo, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  needsEndpoint,
  type StorageProvider,
} from "@hvelv/object-storage/shared";
import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";
import { ScrollArea } from "@hvelv/ui/components/scrollArea";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { copyToClipboard } from "@hvelv/ui/lib/utils";

import { buildStorageIamPolicy } from "@/lib/storage/import/iamPolicy";
import { normalizePrefix } from "@/lib/storage/keyPrefix";

import { storageProviderGuide } from "../storageProviderUi";
import { ClosingSections } from "./sections/ClosingSections";
import { CorsSection } from "./sections/CorsSection";
import { PermissionsPolicy } from "./sections/PermissionsPolicy";
import { ProviderFields } from "./sections/ProviderFields";
import { SetupIntro } from "./sections/SetupIntro";

// HTTP header name in the copy-paste CORS config; must stay literal.
const CORS_EXPOSE_HEADER = "ETag";

interface StorageSetupGuideSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  provider: StorageProvider;
  organizationId: string;
  bucket: string;
  keyPrefix: string;
  disabled?: boolean | undefined;
}

export function StorageSetupGuideSheet({
  open,
  onOpenChange,
  provider,
  organizationId,
  bucket,
  keyPrefix,
  disabled,
}: StorageSetupGuideSheetProps) {
  const { t } = useLingui();
  const [isCopyingPolicy, setIsCopyingPolicy] = useState(false);
  const [isCopyingCors, setIsCopyingCors] = useState(false);

  const guide = useMemo(() => storageProviderGuide(provider, t), [provider, t]);
  const providerName = guide.label;

  const requiresEndpoint = needsEndpoint(provider);
  const keyPrefixValue = keyPrefix || "hvelv/";

  const permissionsPrefix = useMemo(
    () => `${organizationId}/${normalizePrefix(keyPrefix || "hvelv/")}`,
    [keyPrefix, organizationId],
  );

  const currentOrigin = PUBLIC_APP_URL.replace(/\/$/, "");

  const policyJson = useMemo(() => {
    return JSON.stringify(
      buildStorageIamPolicy({
        bucket: bucket.trim() || "<bucket>",
        writePrefix: permissionsPrefix,
      }),
      null,
      2,
    );
  }, [permissionsPrefix, bucket]);

  const corsConfigJson = useMemo(
    () =>
      JSON.stringify(
        [
          {
            AllowedOrigins: [currentOrigin],
            AllowedMethods: ["GET", "PUT", "POST", "DELETE", "HEAD"],
            AllowedHeaders: ["*"],
            ExposeHeaders: [CORS_EXPOSE_HEADER],
            MaxAgeSeconds: 3000,
          },
        ],
        null,
        2,
      ),
    [currentOrigin],
  );

  const onCopyPolicy = () => {
    setIsCopyingPolicy(true);
    copyToClipboard(
      policyJson,
      () => {
        toast.success(t`Policy copied to clipboard`);
        setIsCopyingPolicy(false);
      },
      () => {
        toast.error(t`Failed to copy policy`);
        setIsCopyingPolicy(false);
      },
    );
  };

  const onCopyCors = () => {
    setIsCopyingCors(true);
    copyToClipboard(
      corsConfigJson,
      () => {
        toast.success(t`CORS config copied to clipboard`);
        setIsCopyingCors(false);
      },
      () => {
        toast.error(t`Failed to copy CORS config`);
        setIsCopyingCors(false);
      },
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <ResizableSheetContent
        side="right"
        storageKey="storage-setup-sheet-width"
        defaultWidth={672}
        minWidth={420}
      >
        <SheetHeader>
          <SheetTitle>
            <Trans>Connect {providerName} to Hvelv</Trans>
          </SheetTitle>
          <SheetDescription>
            <Trans>
              Step-by-step setup for endpoint, credentials, permissions, and
              CORS.
            </Trans>
          </SheetDescription>
        </SheetHeader>

        <ScrollArea className="min-h-0 flex-1 px-4 pb-4">
          <div className="space-y-6 text-sm">
            <SetupIntro guide={guide} permissionsPrefix={permissionsPrefix} />

            <ProviderFields
              provider={provider}
              guide={guide}
              bucket={bucket}
              keyPrefix={keyPrefixValue}
            />

            <PermissionsPolicy
              guide={guide}
              provider={guide.label}
              policyJson={policyJson}
              permissionsPrefix={permissionsPrefix}
              requiresEndpoint={requiresEndpoint}
              disabled={disabled}
              isCopying={isCopyingPolicy}
              onCopy={onCopyPolicy}
            />

            <CorsSection
              guide={guide}
              corsConfigJson={corsConfigJson}
              currentOrigin={currentOrigin}
              disabled={disabled}
              isCopying={isCopyingCors}
              onCopy={onCopyCors}
            />

            <ClosingSections guide={guide} />
          </div>
        </ScrollArea>
      </ResizableSheetContent>
    </Sheet>
  );
}
