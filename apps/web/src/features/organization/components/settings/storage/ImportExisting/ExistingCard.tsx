/* @license Enterprise */

"use client";

import { useId, useMemo, useReducer, useState, useTransition } from "react";
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { Badge } from "@hvelv/ui/components/badge";
import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Checkbox } from "@hvelv/ui/components/checkbox";
import { HardDrive, X } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Label } from "@hvelv/ui/components/label";
import {
  ResizableSheetContent,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@hvelv/ui/components/sheet";
import { copyToClipboard } from "@hvelv/ui/lib/utils";

import { ImportWizard, useImportGrant } from "@/features/documents";
import {
  disableStorageImport,
  enableStorageImport,
  latestStorageImportJob,
} from "@/lib/actions/orgStorageImport";
import { actionOutcomeError, readActionError } from "@/lib/api/clientErrors";
import type { StorageMeta } from "@/lib/storage/customerMeta";
import { buildStorageIamPolicy } from "@/lib/storage/import/iamPolicy";
import { normalizeScanPrefix } from "@/lib/storage/import/prefixes";
import { normalizePrefix } from "@/lib/storage/keyPrefix";

type Props = {
  organizationId: string;
  organizationSlug: string;
  organizationMetadata: string | null;
  existing: StorageMeta | null;
  onUpdated: () => Promise<unknown>;
};

export function ExistingCard({
  organizationId,
  organizationSlug,
  organizationMetadata,
  existing,
  onUpdated,
}: Props) {
  const { t } = useLingui();
  const grant = useImportGrant(organizationMetadata);

  const importStatusLabel = (status: string) => {
    switch (status) {
      case "QUEUED":
        return t`Queued`;
      case "RUNNING":
        return t`Running`;
      case "COMPLETED":
        return t`Completed`;
      case "FAILED":
        return t`Failed`;
      case "CANCELLED":
        return t`Cancelled`;
      default:
        return status;
    }
  };
  const [enableOpen, setEnableOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [pending, start] = useTransition();

  const { data: latest = null } = useQuery({
    queryKey: ["org-storage-import-latest", organizationId],
    queryFn: async () => {
      const result = await latestStorageImportJob({
        organizationId: asOrganizationId(organizationId),
      });
      const failure = readActionError(result);
      if (failure) throw actionOutcomeError(failure);
      return result;
    },
    enabled: grant != null,
    staleTime: 30_000,
    select: (result) =>
      result.data
        ? {
            status: result.data.status,
            errorMessage: result.data.errorMessage,
            createdAt: result.data.createdAt,
          }
        : null,
  });

  if (!existing) return null;

  const disable = () => {
    start(async () => {
      const result = await disableStorageImport({
        organizationId: asOrganizationId(organizationId),
      });
      if (!result.success) {
        toast.error(result.error || t`Could not turn import off`);
        return;
      }
      toast.success(t`Import turned off. Your originals were never changed.`);
      await onUpdated();
    });
  };

  return (
    <>
      <Card className="gap-0 p-0!">
        <CardHeader className="flex flex-col gap-0 border-b py-2!">
          <CardTitle className="flex items-center gap-2 text-base font-medium">
            <HardDrive className="h-4 w-4" />
            {t`Import existing files`}
          </CardTitle>
          <CardDescription className="text-xs">
            {grant
              ? t`Browse the prefixes you allowed, then copy selected folders into All Documents or datarooms.`
              : t`Already have files in this bucket? Opt in to scan specific prefixes. We never delete or overwrite originals.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-6 py-4">
          {grant ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                {grant.scanPrefixes.map((prefix) => (
                  <Badge key={prefix || "*"} variant="secondary">
                    {prefix === "" ? t`Entire bucket` : prefix}
                  </Badge>
                ))}
              </div>
              {latest ? (
                <div className="space-y-1">
                  <p className="text-muted-foreground text-xs">
                    {t`Last import`}: {importStatusLabel(latest.status)}
                  </p>
                  {latest.status === "FAILED" && latest.errorMessage ? (
                    <p className="text-destructive text-xs">
                      {latest.errorMessage}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  loading={pending}
                  text={t`Turn off`}
                  onClick={disable}
                />
                <Button
                  type="button"
                  variant="outline"
                  text={t`Change prefixes`}
                  onClick={() => setEnableOpen(true)}
                />
                <Button
                  type="button"
                  text={t`Browse bucket`}
                  onClick={() => setWizardOpen(true)}
                />
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-4">
              <ul className="text-muted-foreground list-disc space-y-1 pl-4 text-xs leading-relaxed">
                <li>{t`You choose which prefixes we may list and read.`}</li>
                <li>
                  {t`Hvelv copies selected files into its own prefix so sharing and the viewer work.`}
                </li>
                <li>{t`Put and Delete stay limited to the Hvelv prefix.`}</li>
              </ul>
              <div className="flex justify-end">
                <Button
                  type="button"
                  text={t`Enable import`}
                  onClick={() => setEnableOpen(true)}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <EnableImportSheet
        open={enableOpen}
        onOpenChange={setEnableOpen}
        organizationId={organizationId}
        existing={existing}
        initialPrefixes={grant?.scanPrefixes ?? []}
        onUpdated={onUpdated}
      />

      <ImportWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        organizationId={organizationId}
        organizationSlug={organizationSlug}
      />
    </>
  );
}

type ImportFormState = {
  draft: string;
  prefixes: string[];
  wholeBucket: boolean;
  wholeBucketAck: boolean;
};

type ImportFormAction =
  | { type: "reset"; initialPrefixes: string[] }
  | { type: "setDraft"; value: string }
  | { type: "addPrefix"; prefix: string }
  | { type: "removePrefix"; prefix: string }
  | { type: "setWholeBucket"; value: boolean }
  | { type: "setWholeBucketAck"; value: boolean };

function createInitialFormState(initialPrefixes: string[]): ImportFormState {
  return {
    draft: "",
    prefixes: initialPrefixes.filter((prefix) => prefix !== ""),
    wholeBucket: initialPrefixes.includes(""),
    wholeBucketAck: false,
  };
}

function importFormReducer(
  state: ImportFormState,
  action: ImportFormAction,
): ImportFormState {
  switch (action.type) {
    case "reset":
      return createInitialFormState(action.initialPrefixes);
    case "setDraft":
      return { ...state, draft: action.value };
    case "addPrefix":
      return state.prefixes.includes(action.prefix)
        ? state
        : { ...state, prefixes: [...state.prefixes, action.prefix], draft: "" };
    case "removePrefix":
      return {
        ...state,
        prefixes: state.prefixes.filter((item) => item !== action.prefix),
      };
    case "setWholeBucket":
      return {
        ...state,
        wholeBucket: action.value,
        wholeBucketAck: action.value ? state.wholeBucketAck : false,
      };
    case "setWholeBucketAck":
      return { ...state, wholeBucketAck: action.value };
    default:
      return state;
  }
}

function EnableImportSheet({
  open,
  onOpenChange,
  organizationId,
  existing,
  initialPrefixes,
  onUpdated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  existing: StorageMeta;
  initialPrefixes: string[];
  onUpdated: () => Promise<unknown>;
}) {
  const { t } = useLingui();
  const wholeBucketId = useId();
  const wholeBucketAckId = useId();
  const [state, dispatch] = useReducer(
    importFormReducer,
    initialPrefixes,
    createInitialFormState,
  );
  const { draft, prefixes, wholeBucket, wholeBucketAck } = state;
  const [pending, start] = useTransition();
  const [copying, setCopying] = useState(false);

  const handleOpenChange = (next: boolean) => {
    if (next) dispatch({ type: "reset", initialPrefixes });
    onOpenChange(next);
  };

  // The org metadata is sanitized client-side, so read the prefix from the
  // gated StorageMeta instead (custom prefixes would otherwise get AWS/root).
  const writePrefix = `${organizationId}/${normalizePrefix(existing.keyPrefix ?? "hvelv/")}`;

  const policy = useMemo(
    () =>
      JSON.stringify(
        buildStorageIamPolicy({
          bucket: existing.bucket,
          writePrefix,
          scanPrefixes: wholeBucket ? [""] : prefixes,
        }),
        null,
        2,
      ),
    [existing.bucket, writePrefix, wholeBucket, prefixes],
  );

  const addPrefix = () => {
    const normalized = normalizeScanPrefix(draft);
    if (!normalized) return;
    if (!/^[A-Za-z0-9._/-]+\/$/.test(normalized)) {
      toast.error(t`Use letters, numbers, _ - . and /`);
      return;
    }
    dispatch({ type: "addPrefix", prefix: normalized });
  };

  const canEnable =
    (wholeBucket && wholeBucketAck) || (!wholeBucket && prefixes.length > 0);

  const onEnable = () => {
    start(async () => {
      const result = await enableStorageImport({
        organizationId: asOrganizationId(organizationId),
        scanPrefixes: wholeBucket ? [""] : prefixes,
        acknowledgeWholeBucket: wholeBucket ? wholeBucketAck : undefined,
      });
      if (!result.success) {
        toast.error(result.error || t`Could not enable import`);
        return;
      }
      toast.success(
        t`Import enabled. Browse the bucket and pick what to bring in.`,
      );
      await onUpdated();
      onOpenChange(false);
    });
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <ResizableSheetContent side="right" className="sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{t`Allow Hvelv to scan existing files`}</SheetTitle>
          <SheetDescription>
            {t`This is separate from storing new uploads. You grant list and read on prefixes you choose. We still cannot delete your originals.`}
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-4">
          <label
            htmlFor={wholeBucketId}
            className="flex items-start gap-2 text-sm"
          >
            <Checkbox
              id={wholeBucketId}
              checked={wholeBucket}
              onCheckedChange={(checked) =>
                dispatch({ type: "setWholeBucket", value: Boolean(checked) })
              }
            />
            <span>
              <span className="font-medium">{t`Scan the entire bucket`}</span>
              <span className="text-muted-foreground mt-0.5 block text-xs">
                {t`Only if this bucket is dedicated to work you want in Hvelv.`}
              </span>
            </span>
          </label>

          {wholeBucket ? (
            <div className="space-y-3">
              <p className="text-muted-foreground text-xs">
                {t`Scanning the entire bucket grants List and Get on every object. Hvelv only copies files you select and never deletes originals.`}
              </p>
              <label
                htmlFor={wholeBucketAckId}
                className="flex items-start gap-2 text-sm"
              >
                <Checkbox
                  id={wholeBucketAckId}
                  checked={wholeBucketAck}
                  onCheckedChange={(checked) =>
                    dispatch({
                      type: "setWholeBucketAck",
                      value: Boolean(checked),
                    })
                  }
                />
                <span>
                  {t`I understand this allows reading the entire bucket`}
                </span>
              </label>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>{t`Prefixes we may list`}</Label>
              <div className="flex gap-2">
                <Input
                  value={draft}
                  onChange={(event) =>
                    dispatch({ type: "setDraft", value: event.target.value })
                  }
                  placeholder={t`deals/`}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    // Enter confirming an IME composition (CJK) must not submit a
                    // half-typed prefix.
                    if (event.nativeEvent.isComposing) {
                      return;
                    }
                    event.preventDefault();
                    addPrefix();
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  text={t`Add`}
                  onClick={addPrefix}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {prefixes.map((prefix) => (
                  <Badge
                    key={prefix}
                    variant="secondary"
                    className="flex items-center gap-1"
                  >
                    {prefix}
                    <button
                      type="button"
                      onClick={() => dispatch({ type: "removePrefix", prefix })}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-sm font-medium">
              {existing.provider && existing.provider !== "aws_s3"
                ? t`Updated access policy (S3-compatible JSON)`
                : t`Updated IAM policy`}
            </div>
            <p className="text-muted-foreground text-xs">
              {existing.provider && existing.provider !== "aws_s3"
                ? t`Map List/Get/Put/Delete in this JSON to your provider's token or policy UI. Put and Delete stay on the Hvelv prefix only.`
                : t`Attach this so List + Get work on the scan prefixes. Put and Delete stay on the Hvelv prefix only.`}
            </p>
            <pre className="bg-muted/30 max-h-48 overflow-auto rounded-md border p-3 font-mono text-xs">
              {policy}
            </pre>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={copying}
                text={t`Copy policy`}
                onClick={() => {
                  setCopying(true);
                  copyToClipboard(
                    policy,
                    () => {
                      toast.success(t`Policy copied`);
                      setCopying(false);
                    },
                    () => setCopying(false),
                  );
                }}
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t px-4 py-3">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            text={t`Cancel`}
            onClick={() => onOpenChange(false)}
          />
          <Button
            type="button"
            disabled={!canEnable}
            loading={pending}
            text={t`Enable import`}
            onClick={onEnable}
          />
        </div>
      </ResizableSheetContent>
    </Sheet>
  );
}
