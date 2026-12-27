/* @license Enterprise */
"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { Form as FormRoot } from "@hvelv/ui/components/form";

import { DeleteDialog } from "@/components/common/DeleteDialog";
import { PageLayout, ScaffoldContainer } from "@/components/layouts";
import { devWhUrl } from "@/lib/utils/routes/settingsRoutes";

import { EndpointCard } from "./sections/EndpointCard";
import { EventsCard } from "./sections/EventsCard";
import { SecurityCard } from "./sections/SecurityCard";
import type { SubmitPayload, WebhookInitialValues } from "./types";
import { useWebhookForm } from "./useWebhookForm";

export default function Form({
  mode,
  organizationSlug,
  title,
  subtitle,
  submitLabel,
  secretHelperText,
  belowForm,
  initialValues,
  loading = false,
  notFound = false,
  onSubmit,
  onDelete,
}: {
  mode: "create" | "edit";
  organizationSlug: string;
  title: string;
  subtitle: string;
  submitLabel: string;
  secretHelperText: string;
  belowForm?: ReactNode | undefined;
  initialValues?: WebhookInitialValues | undefined;
  loading?: boolean | undefined;
  notFound?: boolean | undefined;
  onSubmit: (values: SubmitPayload) => Promise<void>;
  onDelete?: (() => Promise<void>) | undefined;
}) {
  const { t } = useLingui();
  const router = useRouter();

  const webhook = useWebhookForm({
    mode,
    initialValues,
    onSubmit,
    onDelete,
    onDeleted: () => router.push(devWhUrl(organizationSlug)),
  });

  const {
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
  } = webhook;

  return (
    <PageLayout
      title={title}
      subtitle={subtitle}
      scaffoldSectionClassName="w-full pt-2 pb-6"
      size="small"
      primaryActions={
        <div className="flex items-center gap-2">
          <Button variant="ghost" asChild>
            <Link href={devWhUrl(organizationSlug)}>
              {mode === "create" ? t`Cancel` : t`Back`}
            </Link>
          </Button>
          {mode === "edit" && onDelete ? (
            <Button
              variant="destructive"
              onClick={() => setDeleteOpen(true)}
              disabled={pending || loading}
              aria-busy={pending}
              text={t`Delete`}
            />
          ) : null}
          <Button
            onClick={form.handleSubmit(handleSubmit)}
            disabled={
              pending || loading || (!isDirty && !initialValues?.disabledAt)
            }
            aria-busy={pending}
            text={submitLabel}
          />
        </div>
      }
    >
      <ScaffoldContainer size="small">
        {notFound ? (
          <div className="text-muted-foreground text-sm">
            <Trans>Webhook not found</Trans>
          </div>
        ) : (
          <FormRoot {...form}>
            <form
              onSubmit={form.handleSubmit(handleSubmit)}
              className="min-w-0"
            >
              {initialValues?.disabledAt ? (
                <div className="border-destructive/20 bg-destructive/5 text-destructive mb-4 rounded-md border px-3 py-2.5 text-sm">
                  <Trans>
                    Deliveries paused after repeated failures. Saving re-enables
                    this endpoint.
                  </Trans>
                </div>
              ) : null}
              <fieldset
                disabled={loading}
                aria-busy={loading}
                className="m-0 grid min-w-0 grid-cols-1 gap-4 border-0 p-0 lg:grid-cols-3"
              >
                <div className="space-y-4 lg:col-span-2">
                  <EndpointCard form={form} isLoading={loading} />

                  <EventsCard
                    form={form}
                    operations={operations}
                    updateOperation={updateOperation}
                    removeOperation={removeOperation}
                    isLoading={loading}
                  />
                </div>

                <div className="space-y-4">
                  <SecurityCard
                    form={form}
                    mode={mode}
                    hasSecret={hasSecret}
                    secretHelperText={secretHelperText}
                    copySecret={copySecret}
                    isLoading={loading}
                  />
                </div>

                <button
                  type="submit"
                  className="hidden"
                  aria-label={t`Submit`}
                />
              </fieldset>
            </form>
          </FormRoot>
        )}

        {belowForm && !notFound ? (
          <div className="mt-4">{belowForm}</div>
        ) : null}

        {mode === "edit" && onDelete ? (
          <DeleteDialog
            isOpen={deleteOpen}
            onClose={() => setDeleteOpen(false)}
            title={t`Delete webhook`}
            description={t`This will permanently delete the webhook and stop future outbound HTTP notifications. This action cannot be undone.`}
            confirmText={t`Type "delete" to confirm.`}
            confirmWord={t`delete`}
            confirmLabel={t`Delete`}
            onConfirm={confirmDelete}
          />
        ) : null}
      </ScaffoldContainer>
    </PageLayout>
  );
}
