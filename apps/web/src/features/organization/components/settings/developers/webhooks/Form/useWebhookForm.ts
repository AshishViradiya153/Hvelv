"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { WEBHOOK_MAX_CUSTOM_HEADERS } from "@hvelv/shared/webhooks/delivery-options";
import { parseWebhookPattern } from "@hvelv/shared/webhooks/events";
import {
  webhookFormRowsToPatterns,
  webhookPatternsToRows,
} from "@hvelv/shared/webhooks/operation-patterns";
import { isValidWebhookSecret } from "@hvelv/shared/webhooks/secret";
import { copyToClipboard } from "@hvelv/ui/lib/utils";

import type {
  SubmitPayload,
  WebhookInitialValues,
  WebhookOperation,
  WebhookOperationAction,
  WebhookValues,
} from "./types";

function createSchema(t: ReturnType<typeof useLingui>["t"]) {
  const base = z.object({
    targetUrl: z.url({ error: t(msg`Enter a valid URL (https://...)`) }),
    description: z
      .string()
      .max(500, t(msg`Description is too long`))
      .optional(),
    customHeaders: z
      .array(
        z.object({
          name: z.string().max(64),
          value: z.string().max(1024),
          clientKey: z.string().optional(),
        }),
      )
      .max(WEBHOOK_MAX_CUSTOM_HEADERS, t(msg`Too many custom headers`)),
    operations: z
      .array(
        z.object({
          object: z.string().nullable(),
          action: z.string().min(1, t(msg`Select an action`)),
          clientKey: z.string().optional(),
        }),
      )
      .min(1, t(msg`Add at least one filter`)),
  });

  return base.extend({
    secret: z
      .string()
      .trim()
      .refine((value) => value === "" || isValidWebhookSecret(value), {
        error: t(
          msg`Secret must be whsec_ followed by 24-64 base64-encoded bytes. Leave blank to generate one.`,
        ),
      }),
  });
}

interface WebhookFormProps {
  mode: "create" | "edit";
  initialValues?: WebhookInitialValues | undefined;
  onSubmit: (values: SubmitPayload) => Promise<void>;
  onDelete?: (() => Promise<void>) | undefined;
  onDeleted: () => void;
}

export function useWebhookForm({
  initialValues,
  onSubmit,
  onDelete,
  onDeleted,
}: WebhookFormProps) {
  const { t } = useLingui();

  const [pending, startTransition] = useTransition();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const schema = useMemo(() => createSchema(t), [t]);

  const resolver = useMemo(() => zodResolver(schema), [schema]);

  const form = useForm<WebhookValues>({
    resolver,
    defaultValues: {
      targetUrl: "",
      description: "",
      secret: "",
      customHeaders: [],
      operations: [
        { object: null, action: "*", clientKey: crypto.randomUUID() },
      ],
    },
  });

  useEffect(() => {
    if (!initialValues) return;

    // Drop filters for events removed from the catalog so a legacy endpoint
    // can still be loaded and saved.
    const knownPatterns = (initialValues.operations ?? []).filter(
      (pattern) => parseWebhookPattern(pattern) != null,
    );
    const ops = webhookPatternsToRows(knownPatterns).map((op) => ({
      ...op,
      clientKey: crypto.randomUUID(),
    }));

    form.reset({
      targetUrl: initialValues.targetUrl ?? "",
      description: initialValues.description ?? "",
      secret: "",
      customHeaders: (initialValues.customHeaderNames ?? []).map((name) => ({
        name,
        value: "",
        stored: true,
        clientKey: crypto.randomUUID(),
      })),
      operations: ops,
    });
  }, [initialValues, form]);

  const hasSecret = Boolean(initialValues?.hasSecret);

  const operationsRaw = useWatch({ control: form.control, name: "operations" });
  const operations = useMemo<WebhookOperation[]>(
    () => operationsRaw as WebhookOperation[],
    [operationsRaw],
  );

  const isDirty = form.formState.isDirty;

  const updateOperation = (
    index: number,
    field: "object" | "action",
    value: string | null,
  ) => {
    const current = form.getValues("operations") as WebhookOperation[];
    const next = current.slice();
    const op = next[index] ?? {
      object: null,
      action: "*" as WebhookOperationAction,
      clientKey: crypto.randomUUID(),
    };
    next[index] = {
      ...op,
      clientKey: op.clientKey ?? crypto.randomUUID(),
      [field]: value,
    };

    const last = next[next.length - 1];
    if (last?.object) {
      next.push({
        object: null,
        action: "*",
        clientKey: crypto.randomUUID(),
      });
    }

    form.setValue("operations", next, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const removeOperation = (index: number) => {
    const current = form.getValues("operations") as WebhookOperation[];
    const next = current.filter((_, i) => i !== index);

    if (next.length === 0) {
      next.push({
        object: null,
        action: "*",
        clientKey: crypto.randomUUID(),
      });
    }

    const last = next[next.length - 1];
    if (last?.object) {
      next.push({
        object: null,
        action: "*",
        clientKey: crypto.randomUUID(),
      });
    }

    form.setValue("operations", next, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const copySecret = async () => {
    const secret = form.getValues("secret").trim();
    if (!secret) {
      toast.message(t`Enter a secret to copy`);
      return;
    }

    toast.promise(
      new Promise<void>((resolve, reject) => {
        copyToClipboard(secret, resolve, reject);
      }),
      {
        loading: t`Copying...`,
        success: t`Secret copied`,
        error: t`Failed to copy secret`,
      },
    );
  };

  const handleSubmit = async () => {
    startTransition(async () => {
      try {
        const values = form.getValues();
        const patterns = webhookFormRowsToPatterns(values.operations);

        if (patterns.length === 0) {
          toast.error(t`Add at least one filter`);
          return;
        }

        const rows = values.customHeaders;
        const headers: Record<string, string | null> = {};
        // Stored names that are gone from the form were removed.
        for (const name of initialValues?.customHeaderNames ?? []) {
          if (!rows.some((row) => row.stored && row.name === name)) {
            headers[name] = null;
          }
        }
        for (const header of rows) {
          const name = header.name.trim();
          const value = header.value.trim();
          if (!name && !value) continue;
          if (header.stored && !value) continue;
          headers[name] = value;
        }

        await onSubmit({
          targetUrl: values.targetUrl,
          description: values.description,
          secret: values.secret.trim(),
          customHeaders:
            Object.keys(headers).length === 0 ? undefined : headers,
          operations: patterns,
        });

        form.reset({
          targetUrl: values.targetUrl,
          description: values.description ?? "",
          secret: "",
          customHeaders: rows
            .filter((row) => row.name.trim())
            .map((row) => ({
              name: row.name.trim(),
              value: "",
              stored: true,
              clientKey: row.clientKey,
            })),
          operations: form.getValues("operations"),
        });
      } catch (error) {
        // The caller owns the toast UX (usually via toast.promise).
        console.error("Webhook form submit failed:", error);
      }
    });
  };

  const confirmDelete = useCallback(async () => {
    if (!onDelete) return { success: false, error: t`Delete is not available` };

    try {
      const deleteOperation = onDelete();
      toast.promise(deleteOperation, {
        loading: t`Deleting webhook...`,
        success: t`Webhook deleted`,
        error: (e) =>
          e instanceof Error ? e.message : t`Failed to delete webhook`,
      });
      await deleteOperation;

      onDeleted();
      return { success: true };
    } catch (e) {
      return {
        success: false,
        error: e instanceof Error ? e.message : t`Failed to delete webhook`,
      };
    }
  }, [onDelete, t, onDeleted]);

  return {
    pending,
    deleteOpen,
    setDeleteOpen,
    form,
    operations,
    hasSecret,
    isDirty,
    updateOperation,
    removeOperation,
    copySecret,
    handleSubmit,
    confirmDelete,
  };
}
