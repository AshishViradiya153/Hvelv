"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogSection,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Check, Copy } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hvelv/ui/components/select";

import { createApiKeySchema, isAdmin } from "@/features/auth";
import { useOrg } from "@/features/organization/hooks/org/directory/useOrg";
import type { ApiKey } from "@/hooks/query/api-keys/useApiKeys";
import { useCopyText } from "@/hooks/ui/useCopyText";
import { readRestErrorBody } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

type CreatedKey = ApiKey & { secret: string };

type KeyValues = {
  owner: "organization" | "personal";
  name: string;
  expiry: "never" | "30" | "90" | "365";
};

const EXPIRY_DAYS: Record<KeyValues["expiry"], number | null> = {
  never: null,
  "30": 30,
  "90": 90,
  "365": 365,
};

export function CreateDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const { t, i18n } = useLingui();
  const translate = useMemo(() => msgTr(i18n), [i18n]);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<CreatedKey | null>(null);
  const { copied, copy, reset: resetCopy } = useCopyText();
  const abortRef = useRef<AbortController | null>(null);
  const requestRef = useRef<{ key: string; body: string } | null>(null);
  // Organization keys act as ADMIN; only admins may mint them. Personal keys
  // are capped by their creator's live role.
  const { organization } = useOrg();
  const canCreateOrgKeys = isAdmin(organization?.userRole);

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, t`Name is required`)
          .max(100, t`Name is too long`),
        owner: z.enum(["organization", "personal"]),
        expiry: z.enum(["never", "30", "90", "365"]),
      }),
    [t],
  );

  const form = useForm<KeyValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      owner: "organization",
      name: "",
      expiry: "90",
    },
  });

  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setCreated(null);
      setSaving(false);
    }
  }

  useEffect(() => {
    if (open) {
      form.reset();
      form.setValue("owner", canCreateOrgKeys ? "organization" : "personal");
      resetCopy();
    }
  }, [open, form, resetCopy, canCreateOrgKeys]);

  const resetForm = useCallback(() => {
    form.reset();
    setSaving(false);
    setCreated(null);
    resetCopy();
  }, [form, resetCopy]);

  const close = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    requestRef.current = null;
    if (created) onCreated();
    resetForm();
    onOpenChange(false);
  }, [created, onCreated, onOpenChange, resetForm]);

  const submit = useCallback(
    async (values: KeyValues) => {
      const payload = {
        owner: values.owner,
        name: values.name.trim(),
        expiresInDays: EXPIRY_DAYS[values.expiry],
      };
      if (!createApiKeySchema(translate).safeParse(payload).success) {
        toast.error(t`Failed to create API key`);
        return;
      }
      const requestBody = JSON.stringify(payload);
      if (requestRef.current?.body !== requestBody) {
        requestRef.current = { key: crypto.randomUUID(), body: requestBody };
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setSaving(true);
      try {
        const response = await orgFetch(`/api/v1/api-keys`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": requestRef.current.key,
          },
          body: requestBody,
          signal: controller.signal,
        });
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          throw new Error(
            readRestErrorBody(
              body,
              response.status,
              t`Failed to create API key`,
            ).message,
          );
        }
        const rawBody: unknown = await response.json().catch(() => null);
        const responseBody = rawBody as {
          data?: CreatedKey | undefined;
        } | null;
        if (!responseBody?.data?.secret) {
          throw new Error(
            response.headers.get("Idempotency-Replayed") === "true"
              ? t`This key was already created, but its secret cannot be shown again. Revoke it and create a new one.`
              : t`Failed to create API key`,
          );
        }
        setCreated(responseBody.data);
      } catch (error) {
        if (controller.signal.aborted) return;
        toast.error(
          error instanceof Error ? error.message : t`Failed to create API key`,
        );
      } finally {
        if (!controller.signal.aborted) {
          abortRef.current = null;
          setSaving(false);
        }
      }
    },
    [t, translate],
  );

  // handleSubmit runs inside the event (not render) to satisfy refs lint.
  const onSubmit = useCallback(
    (event: SyntheticEvent<HTMLFormElement>) => {
      void form.handleSubmit(submit)(event);
    },
    [form, submit],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent className="sm:max-w-md">
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>
                <Trans>Save your API key</Trans>
              </DialogTitle>
              <DialogDescription>
                <Trans>Copy it now. It will never be shown again.</Trans>
              </DialogDescription>
            </DialogHeader>
            <DialogSection>
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={created.secret}
                  className="font-mono"
                  autoComplete="off"
                  autoFocus
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  tooltip={copied ? t`Copied` : t`Copy API key`}
                  onClick={() => copy(created.secret)}
                  icon={
                    copied ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )
                  }
                />
              </div>
            </DialogSection>
            <DialogFooter>
              <Button onClick={close} text={t`Done`} />
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                <Trans>Create API key</Trans>
              </DialogTitle>
              <DialogDescription>
                <Trans>
                  The key wields the API-capable permissions of its role, capped
                  at creation. Personal keys also shrink when your role changes.
                </Trans>
              </DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={onSubmit}>
                <DialogSection className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          <Trans>Name</Trans>
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder={t`CI pipeline`}
                            autoComplete="off"
                            disabled={saving}
                            autoFocus
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="owner"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex flex-row items-center justify-between gap-4">
                          <FormLabel>
                            <Trans>Owner</Trans>
                          </FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}
                            disabled={saving}
                          >
                            <FormControl>
                              <SelectTrigger className="w-44">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem
                                value="organization"
                                disabled={!canCreateOrgKeys}
                              >
                                <Trans>Organization</Trans>
                              </SelectItem>
                              <SelectItem value="personal">
                                <Trans>You</Trans>
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <p className="text-muted-foreground text-xs">
                          {field.value === "organization"
                            ? t`Keeps working if you leave. Use for integrations.`
                            : t`Acts as you and is revoked if you leave. Use for scripts.`}
                        </p>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="expiry"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex flex-row items-center justify-between gap-4">
                          <FormLabel>
                            <Trans>Expiry</Trans>
                          </FormLabel>
                          <Select
                            value={field.value}
                            onValueChange={field.onChange}
                            disabled={saving}
                          >
                            <FormControl>
                              <SelectTrigger className="w-44">
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="never">
                                <Trans>Never</Trans>
                              </SelectItem>
                              <SelectItem value="30">
                                <Trans>30 days</Trans>
                              </SelectItem>
                              <SelectItem value="90">
                                <Trans>90 days</Trans>
                              </SelectItem>
                              <SelectItem value="365">
                                <Trans>1 year</Trans>
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </DialogSection>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saving}
                    onClick={close}
                    text={t`Cancel`}
                  />
                  <Button
                    type="submit"
                    disabled={saving}
                    loading={saving}
                    text={saving ? t`Creating` : t`Create key`}
                  />
                </DialogFooter>
              </form>
            </Form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
