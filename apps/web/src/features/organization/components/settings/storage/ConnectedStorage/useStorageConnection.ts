/* @license Enterprise */

"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useTransition,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import {
  assertProviderEndpoint,
  defaultPathStyle,
  defaultRegion,
  needsEndpoint,
  type StorageProvider,
} from "@hvelv/object-storage/shared";
import { asOrganizationId } from "@hvelv/shared/lib/ids";

import {
  connectStorage,
  disconnectStorage,
  testConnectedStorage,
  testStorageConn,
} from "@/lib/actions/orgStorage";
import { encTransitCreds } from "@/lib/crypto/transitCreds.client";
import { MAX_CRED_VALUE_BYTES } from "@/lib/crypto/transitEnvelope";
import {
  formDefaults,
  providerSchema,
  type StorageMeta,
} from "@/lib/storage/customerMeta";
import { isAwsRegionString } from "@/lib/utils/awsRegion";

import {
  initialStorageActionState,
  isBusy,
  storageActionReducer,
  type StorageAction,
} from "./storageActionState";

type TestConnectionResult = Awaited<ReturnType<typeof testStorageConn>>;

export interface CredentialReveal {
  accessKey: boolean;
  secretKey: boolean;
}

interface StorageConnectionProps {
  organizationId: string;
  onUpdated: () => Promise<unknown>;
  existing: StorageMeta | null;
}

export function useStorageConnection({
  organizationId,
  onUpdated,
  existing,
}: StorageConnectionProps) {
  const { t } = useLingui();

  const schema = useMemo(
    () =>
      z
        .object({
          provider: providerSchema,
          endpoint: z
            .string()
            .trim()
            .check(z.url(t`Enter a valid endpoint URL`))
            .optional()
            .or(z.literal("")),
          bucket: z
            .string()
            .trim()
            .min(1, t`Bucket is required`),
          region: z
            .string()
            .trim()
            .min(1, t`Signing region is required`),
          keyPrefix: z
            .string()
            .trim()
            .min(1, t`Prefix is required (example: hvelv/)`),
          forcePathStyle: z.boolean(),
          accessKeyId: z.string().trim(),
          secretAccessKey: z.string().trim(),
        })
        .superRefine((v, ctx) => {
          if (needsEndpoint(v.provider)) {
            if (!v.endpoint || v.endpoint.trim().length === 0) {
              ctx.addIssue({
                code: "custom",
                path: ["endpoint"],
                message: t`Endpoint is required`,
              });
            }
          }
          const hasAccess = v.accessKeyId.length > 0;
          const hasSecret = v.secretAccessKey.length > 0;
          if (hasAccess !== hasSecret) {
            const bothKeysMessage = t`Enter both Access key and Secret key to update credentials`;
            ctx.addIssue({
              code: "custom",
              path: ["accessKeyId"],
              message: bothKeysMessage,
            });
            ctx.addIssue({
              code: "custom",
              path: ["secretAccessKey"],
              message: bothKeysMessage,
            });
          }

          if (v.endpoint && v.endpoint.trim().length > 0) {
            try {
              assertProviderEndpoint({
                provider: v.provider,
                endpoint: v.endpoint,
              });
            } catch (e: unknown) {
              ctx.addIssue({
                code: "custom",
                path: ["endpoint"],
                message: e instanceof Error ? e.message : t`Invalid endpoint`,
              });
            }
          }

          // aws_s3 synthesizes its endpoint from the region, so the region must
          // be a real AWS region identifier (mirrors the server-side check).
          if (v.provider === "aws_s3" && !isAwsRegionString(v.region)) {
            ctx.addIssue({
              code: "custom",
              path: ["region"],
              message: t`Enter a valid AWS region (e.g. us-east-1)`,
            });
          }
        }),
    [t],
  );

  const rotateSchema = useMemo(
    () =>
      z.object({
        accessKeyId: z
          .string()
          .trim()
          .min(1, t`Access key is required`),
        secretAccessKey: z
          .string()
          .trim()
          .min(1, t`Secret key is required`),
      }),
    [t],
  );

  const [isTransitionPending, startTransition] = useTransition();
  const [actionState, dispatch] = useReducer(
    storageActionReducer,
    initialStorageActionState,
  );
  const pendingAction = actionState.pending;
  const isPending = isTransitionPending || isBusy(actionState);
  const runAction = useCallback(
    (action: StorageAction, fn: () => Promise<void>) => {
      if (isBusy(actionState)) return;
      dispatch({ type: "start", action });
      startTransition(async () => {
        try {
          await fn();
        } finally {
          dispatch({ type: "finish", action });
        }
      });
    },
    [actionState],
  );
  const [rotateOpen, setRotateOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [reveal, setReveal] = useState<CredentialReveal>({
    accessKey: false,
    secretKey: false,
  });
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false);
  const [confirmConnectOpen, setConfirmConnectOpen] = useState(false);
  const pendingValuesRef = useRef<z.infer<typeof schema> | null>(null);

  const reportTestResult = useCallback(
    (result: TestConnectionResult): void => {
      if (!result.success) {
        toast.error(result.error || t`Test failed`);
        return;
      }
      if (result.data.ok) {
        toast.success(t`Connection successful`);
        return;
      }
      toast.error(t`Test failed`, {
        description: result.data.message || undefined,
      });
    },
    [t],
  );

  const defaultValues = useMemo(() => formDefaults(existing), [existing]);

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: "onSubmit",
  });

  // Content key, not identity: a refetch can return an equal-but-new
  // `existing`, which must not reset in-progress edits.
  const defaultsKey = JSON.stringify(defaultValues);
  // `form.reset()` notifies mounted Controllers, so it must not run while
  // ConnectedStorage renders; sync changed defaults from an effect instead.
  const prevDefaultsKeyRef = useRef(defaultsKey);
  useEffect(() => {
    if (prevDefaultsKeyRef.current === defaultsKey) return;
    prevDefaultsKeyRef.current = defaultsKey;
    form.reset(defaultValues);
  }, [defaultsKey, defaultValues, form]);

  const rotateForm = useForm<z.infer<typeof rotateSchema>>({
    resolver: zodResolver(rotateSchema),
    defaultValues: { accessKeyId: "", secretAccessKey: "" },
    mode: "onSubmit",
  });

  const provider = useWatch({
    control: form.control,
    name: "provider",
  });
  const bucket = useWatch({ control: form.control, name: "bucket" });
  const keyPrefix = useWatch({ control: form.control, name: "keyPrefix" });

  const onProviderChange = useCallback(
    (nextProvider: StorageProvider) => {
      // Reset-once: apply provider defaults only when untouched (empty or
      // still the previous provider's default) — never clobber hand input.
      const currentProvider = form.getValues("provider");
      const currentRegion = form.getValues("region");
      const regionUntouched =
        !currentRegion.trim() ||
        currentRegion === defaultRegion(currentProvider);
      const pathStyleUntouched =
        form.getValues("forcePathStyle") === defaultPathStyle(currentProvider);

      form.setValue("provider", nextProvider, {
        shouldDirty: true,
        shouldValidate: true,
      });

      const region = defaultRegion(nextProvider);
      if (region && regionUntouched) {
        form.setValue("region", region, {
          shouldDirty: true,
          shouldValidate: false,
        });
      }
      if (pathStyleUntouched) {
        form.setValue("forcePathStyle", defaultPathStyle(nextProvider), {
          shouldDirty: true,
          shouldValidate: false,
        });
      }
    },
    [form],
  );

  const connectionStatus = existing?.credentialId
    ? t`Connected`
    : t`Not connected`;
  const accessKeyIdLast4 = existing?.accessKeyIdLast4;

  const encrypt = useCallback(
    async (accessKeyId: string, secretAccessKey: string) => {
      // Fail fast on oversize input; the envelope would reject it anyway.
      if (
        new TextEncoder().encode(accessKeyId).length > MAX_CRED_VALUE_BYTES ||
        new TextEncoder().encode(secretAccessKey).length > MAX_CRED_VALUE_BYTES
      ) {
        toast.error(
          t`Credentials are too long. Check the access key and secret key.`,
        );
        return null;
      }
      try {
        return await encTransitCreds(
          { accessKeyId, secretAccessKey },
          { organizationId },
        );
      } catch {
        toast.error(
          t`Could not encrypt credentials before sending. Check storage encryption configuration.`,
        );
        return null;
      }
    },
    [t, organizationId],
  );

  const testDraft = () => {
    const values = form.getValues();
    if (!values.accessKeyId || !values.secretAccessKey) {
      toast.error(t`Enter Access key and Secret key to test the connection`);
      return;
    }
    if (
      needsEndpoint(values.provider) &&
      (!values.endpoint || values.endpoint.trim().length === 0)
    ) {
      toast.error(t`Endpoint is required to test the connection`);
      return;
    }
    runAction("testDraft", async () => {
      const encrypted = await encrypt(
        values.accessKeyId,
        values.secretAccessKey,
      );
      if (!encrypted) return;

      const res = await testStorageConn({
        organizationId: asOrganizationId(organizationId),
        provider: values.provider,
        endpoint: values.endpoint ?? "",
        bucket: values.bucket,
        region: values.region,
        keyPrefix: values.keyPrefix,
        forcePathStyle: values.forcePathStyle,
        accessKeyId: encrypted.accessKeyId,
        secretAccessKey: encrypted.secretAccessKey,
      });
      reportTestResult(res);
    });
  };

  const testSaved = () => {
    runAction("testSaved", async () => {
      reportTestResult(await testConnectedStorage({ organizationId }));
    });
  };

  const onRotate = (values: z.infer<typeof rotateSchema>) => {
    if (!existing?.credentialId) {
      toast.error(t`Connect storage before rotating credentials`);
      return;
    }
    runAction("rotate", async () => {
      const stored = existing.provider ?? "aws_s3";
      const encrypted = await encrypt(
        values.accessKeyId,
        values.secretAccessKey,
      );
      if (!encrypted) return;

      const result = await connectStorage({
        organizationId: asOrganizationId(organizationId),
        provider: stored,
        endpoint: existing.endpoint,
        bucket: existing.bucket,
        region: existing.region,
        keyPrefix: existing.keyPrefix ?? "hvelv/",
        forcePathStyle: existing.forcePathStyle ?? defaultPathStyle(stored),
        accessKeyId: encrypted.accessKeyId,
        secretAccessKey: encrypted.secretAccessKey,
      });

      if (!result.success) {
        toast.error(result.error || t`Failed to rotate credentials`);
        return;
      }

      toast.success(t`Credentials rotated`);
      if (result.data.warning) toast.warning(result.data.warning);
      rotateForm.reset({ accessKeyId: "", secretAccessKey: "" });
      setRotateOpen(false);
      await onUpdated();
    });
  };

  const performSubmit = (values: z.infer<typeof schema>, isUpdate: boolean) => {
    runAction("connect", async () => {
      if (!existing?.credentialId) {
        if (!values.accessKeyId || !values.secretAccessKey) {
          toast.error(t`Access key and Secret key are required to connect`);
          return;
        }
      }
      if (
        needsEndpoint(values.provider) &&
        (!values.endpoint || values.endpoint.trim().length === 0)
      ) {
        toast.error(t`Endpoint is required`);
        return;
      }

      let accessKeyId = values.accessKeyId;
      let secretAccessKey = values.secretAccessKey;
      if (accessKeyId && secretAccessKey) {
        const encrypted = await encrypt(accessKeyId, secretAccessKey);
        if (!encrypted) return;
        accessKeyId = encrypted.accessKeyId;
        secretAccessKey = encrypted.secretAccessKey;
      }

      const result = await connectStorage({
        organizationId: asOrganizationId(organizationId),
        provider: values.provider,
        endpoint: values.endpoint ?? "",
        bucket: values.bucket,
        region: values.region,
        keyPrefix: values.keyPrefix,
        forcePathStyle: values.forcePathStyle,
        accessKeyId,
        secretAccessKey,
      });

      if (!result.success) {
        toast.error(
          result.error ||
            (isUpdate
              ? t`Failed to update connection`
              : t`Failed to connect storage`),
        );
        return;
      }

      toast.success(
        isUpdate ? t`Storage connection updated` : t`Storage connected`,
      );
      if (result.data.warning) toast.warning(result.data.warning);
      form.reset({ ...values, accessKeyId: "", secretAccessKey: "" });
      pendingValuesRef.current = null;
      setConfirmUpdateOpen(false);
      setConfirmConnectOpen(false);
      await onUpdated();
    });
  };

  const onSubmit = (values: z.infer<typeof schema>) => {
    // Stash the validated snapshot from `handleSubmit`; the confirm step must not
    // re-read editable form state.
    pendingValuesRef.current = values;
    if (existing?.credentialId) {
      setConfirmUpdateOpen(true);
      return;
    }
    setConfirmConnectOpen(true);
  };

  const onConfirmUpdate = () => {
    const values = pendingValuesRef.current;
    if (!values) {
      setConfirmUpdateOpen(false);
      return;
    }
    performSubmit(values, true);
  };

  const onConfirmConnect = () => {
    const values = pendingValuesRef.current;
    if (!values) {
      setConfirmConnectOpen(false);
      return;
    }
    performSubmit(values, false);
  };

  const onDisconnect = () => {
    runAction("disconnect", async () => {
      const result = await disconnectStorage({
        organizationId: asOrganizationId(organizationId),
      });
      if (!result.success) {
        toast.error(result.error || t`Failed to disconnect storage`);
        return;
      }
      toast.success(t`Storage disconnected`);
      setDisconnectOpen(false);
      await onUpdated();
    });
  };

  return {
    isPending,
    pendingAction,
    rotateOpen,
    setRotateOpen,
    setupOpen,
    setSetupOpen,
    reveal,
    setReveal,
    disconnectOpen,
    setDisconnectOpen,
    confirmUpdateOpen,
    setConfirmUpdateOpen,
    confirmConnectOpen,
    setConfirmConnectOpen,
    form,
    rotateForm,
    provider,
    bucket,
    keyPrefix,
    connectionStatus,
    accessKeyIdLast4,
    onProviderChange,
    testDraft,
    testSaved,
    onRotate,
    onSubmit,
    onConfirmUpdate,
    onConfirmConnect,
    onDisconnect,
  };
}
