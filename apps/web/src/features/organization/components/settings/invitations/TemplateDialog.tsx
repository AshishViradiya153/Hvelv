/* @license Enterprise */

"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type RefObject,
} from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { asOrganizationId } from "@hvelv/shared/lib/ids";
import { Button } from "@hvelv/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hvelv/ui/components/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";
import { InviteComposer } from "@hvelv/ui/components/inviteComposer";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@hvelv/ui/components/resizable";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@hvelv/ui/components/select";
import { Skeleton } from "@hvelv/ui/components/skeleton";
import { Switch } from "@hvelv/ui/components/switch";
import { useIsMobile } from "@hvelv/ui/hooks/useMobile";
import { useResizableInDialog } from "@hvelv/ui/hooks/useResizableInDialog";
import { cn } from "@hvelv/ui/lib/utils";

import {
  examples,
  MSG_MAX_LEN,
  SUBJECT_PLACEHOLDER,
  TemplatePreview,
  TemplateVarsHint,
  useInviteTemplate,
  type Example,
} from "@/features/sharing";
import { upsertInviteTemplate } from "@/lib/actions/inviteTemplate";
import type {
  InviteTemplate,
  InviteTemplateMeta,
} from "@/lib/types/inviteTemplate";

import {
  createSchema,
  toFormValues,
  type TemplateFormMessages,
  type TemplateValues,
} from "./templateForm";

const SHELL_CLASS =
  "flex max-h-[min(92dvh,900px)] w-[min(96vw,1120px)] max-w-none flex-col p-0";

function TemplateExamples({
  examples: items,
  selectedId,
  disabled = false,
  onSelect,
}: {
  examples: Example[];
  selectedId: string | null;
  disabled?: boolean | undefined;
  onSelect: (id: string) => void;
}) {
  const { t } = useLingui();
  return (
    <div className="space-y-2">
      <p className="text-foreground text-xs font-medium">
        <Trans>Examples</Trans>
      </p>
      <div
        className="flex flex-wrap gap-1.5"
        role="listbox"
        aria-label={t`Invitation template examples`}
      >
        {items.map((ex) => {
          const active = selectedId === ex.id;
          return (
            <button
              key={ex.id}
              type="button"
              role="option"
              aria-selected={active}
              disabled={disabled}
              title={ex.description}
              onClick={() => onSelect(ex.id)}
              className={cn(
                "border-border inline-flex h-7 items-center rounded-md border px-2.5 text-xs font-medium transition-colors",
                "disabled:pointer-events-none disabled:opacity-50",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-foreground hover:bg-muted",
              )}
            >
              {ex.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  organizationSlug?: string | undefined;
  organizationName?: string | undefined;
  template?: InviteTemplateMeta | null | undefined;
  onSaved: () => void;
}

interface FormProps {
  organizationId: string;
  orgName: string;
  template?: InviteTemplate | null | undefined;
  isLoading?: boolean | undefined;
  onOpenChange: (open: boolean) => void;
  canCloseRef: RefObject<() => boolean>;
  onSaved: () => void;
}

function DialogForm({
  organizationId,
  orgName,
  template,
  isLoading = false,
  onOpenChange,
  canCloseRef,
  onSaved,
}: FormProps) {
  const { i18n, t } = useLingui();
  const { panelGroupProps, handleProps, dialogContentProps } =
    useResizableInDialog();
  const [isPending, startTransition] = useTransition();
  const [charCount, setCharCount] = useState(0);
  const [overLimit, setOverLimit] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const isMobile = useIsMobile();
  const isEdit = Boolean(template?.id);
  const tr = msgTr(i18n);
  const formMessages = useMemo<TemplateFormMessages>(
    () => ({
      nameRequired: t`Name is required`,
      nameTooLong: t`Name is too long`,
      subjectRequired: t`Subject is required`,
      subjectTooLong: t`Subject is too long`,
      messageTooLong: t`Message is too long`,
    }),
    [t],
  );
  const schema = useMemo(() => createSchema(formMessages), [formMessages]);
  const starterExamples = useMemo(() => examples(tr), [tr]);

  const form = useForm<TemplateValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(template),
  });

  const subject = useWatch({ control: form.control, name: "subject" });
  const body = useWatch({ control: form.control, name: "body" });
  const linkType = useWatch({ control: form.control, name: "linkType" });

  useEffect(() => {
    canCloseRef.current = () => !isPending;
  }, [canCloseRef, isPending]);

  const applyExample = useCallback(
    (id: string) => {
      const ex = starterExamples.find((item) => item.id === id);
      if (!ex) return;

      form.setValue("name", ex.name, { shouldDirty: true });
      form.setValue("subject", ex.subject, { shouldDirty: true });
      form.setValue("body", ex.body, {
        shouldDirty: true,
        shouldValidate: true,
      });
      form.setValue("linkType", ex.linkType, { shouldDirty: true });
      setSelectedId(id);
      toast.success(t`Example applied - customize the text before saving`);
    },
    [starterExamples, form, t],
  );

  const close = (next: boolean) => {
    if (isPending) return;
    onOpenChange(next);
  };

  const onSubmit = (values: TemplateValues) => {
    if (overLimit) {
      toast.error(formMessages.messageTooLong);
      return;
    }

    startTransition(async () => {
      const result = await upsertInviteTemplate({
        id: template?.id,
        organizationId: asOrganizationId(organizationId),
        name: values.name,
        subject: values.subject,
        body: values.body,
        linkTypeContext: values.linkType === "ALL" ? null : values.linkType,
        isDefault: values.isDefault,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(isEdit ? t`Template updated` : t`Template created`);
      onSaved();
      onOpenChange(false);
    });
  };

  const formBody = (
    <>
      {!isEdit ? (
        <TemplateExamples
          examples={starterExamples}
          selectedId={selectedId}
          disabled={isPending || isLoading}
          onSelect={applyExample}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                <Trans>Template name</Trans>
              </FormLabel>
              <FormControl>
                <Input
                  placeholder={t`Investor update`}
                  autoFocus
                  {...field}
                  disabled={isPending || isLoading}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="linkType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                <Trans>Applies to</Trans>
              </FormLabel>
              <Select
                value={field.value}
                onValueChange={field.onChange}
                disabled={isPending || isLoading}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="ALL">
                    <Trans>All link types</Trans>
                  </SelectItem>
                  <SelectItem value="DOCUMENT">
                    <Trans>Documents</Trans>
                  </SelectItem>
                  <SelectItem value="DATAROOM">
                    <Trans>Data rooms</Trans>
                  </SelectItem>
                  <SelectItem value="FILE_REQUEST">
                    <Trans>File requests</Trans>
                  </SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={form.control}
        name="subject"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              <Trans>Subject</Trans>
            </FormLabel>
            <FormControl>
              <Input
                placeholder={SUBJECT_PLACEHOLDER}
                {...field}
                disabled={isPending || isLoading}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="body"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center justify-between gap-2">
              <FormLabel>
                <Trans>Message</Trans>
              </FormLabel>
              <span
                className={cn(
                  "text-xs",
                  overLimit ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {charCount} / {MSG_MAX_LEN}
              </span>
            </div>
            <FormControl>
              <InviteComposer
                key={selectedId ?? "custom"}
                value={field.value}
                onChange={field.onChange}
                onCharacterCountChange={(count, isOver) => {
                  setCharCount(count);
                  setOverLimit(isOver);
                }}
                maxLength={MSG_MAX_LEN}
                disabled={isPending || isLoading}
                placeholder={t`Add context for your recipients…`}
                editorAriaLabel={t`Template message`}
              />
            </FormControl>
            <FormDescription className="text-muted-foreground">
              <TemplateVarsHint />
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="isDefault"
        render={({ field }) => (
          <FormItem className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
            <div className="space-y-0.5">
              <FormLabel className="text-sm font-medium">
                <Trans>Default template</Trans>
              </FormLabel>
              <FormDescription className="text-muted-foreground text-xs">
                <Trans>
                  Pre-select in the send dialog for matching link types.
                </Trans>
              </FormDescription>
            </div>
            <FormControl>
              <Switch
                checked={field.value}
                onCheckedChange={field.onChange}
                disabled={isPending || isLoading}
              />
            </FormControl>
          </FormItem>
        )}
      />
    </>
  );

  return (
    <DialogContent
      size="xxxlarge"
      className={SHELL_CLASS}
      {...dialogContentProps}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <DialogHeader className="shrink-0">
          <DialogTitle>
            {isEdit ? (
              <Trans>Edit invitation template</Trans>
            ) : (
              <Trans>Create invitation template</Trans>
            )}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground sr-only">
            <Trans>
              Reusable email subject and message for send-via-email invitations.
            </Trans>
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            {isMobile ? (
              <div className="border-border text-foreground min-h-0 flex-1 space-y-4 overflow-y-auto border-t p-4">
                {formBody}
              </div>
            ) : (
              <ResizablePanelGroup
                id="template-dialog-split"
                orientation="horizontal"
                className="border-border min-h-0 flex-1 border-t"
                {...panelGroupProps}
              >
                <ResizablePanel
                  id="template-form"
                  defaultSize={50}
                  minSize={32}
                  maxSize={68}
                  className="min-h-0"
                >
                  <div className="text-foreground h-full min-h-0 space-y-4 overflow-y-auto p-3">
                    {formBody}
                  </div>
                </ResizablePanel>
                <ResizableHandle withHandle {...handleProps} />
                <ResizablePanel
                  id="template-preview"
                  defaultSize={50}
                  minSize={32}
                  className="min-h-0"
                >
                  <aside
                    className="h-full min-h-0 overflow-hidden"
                    aria-busy={isLoading || undefined}
                  >
                    {isLoading ? (
                      <Skeleton className="h-full w-full" />
                    ) : (
                      <TemplatePreview
                        subject={subject}
                        body={body}
                        linkType={linkType}
                        orgName={orgName}
                      />
                    )}
                  </aside>
                </ResizablePanel>
              </ResizablePanelGroup>
            )}

            <DialogFooter className="shrink-0">
              <Button
                type="button"
                variant="outline"
                disabled={isPending || isLoading}
                onClick={() => close(false)}
                text={t`Cancel`}
              />
              <Button
                type="submit"
                disabled={isPending || isLoading || overLimit}
                loading={isPending || isLoading}
                text={isEdit ? t`Save changes` : t`Create template`}
              />
            </DialogFooter>
          </form>
        </Form>
      </div>
    </DialogContent>
  );
}

export function TemplateDialog({
  open,
  onOpenChange,
  organizationId,
  organizationSlug = "",
  organizationName = "",
  template,
  onSaved,
}: DialogProps) {
  const { t } = useLingui();
  const isEdit = Boolean(template?.id);
  const { template: loadedTemplate, isPending: isTemplatePending } =
    useInviteTemplate({
      organizationSlug,
      templateId: template?.id ?? "",
      enabled: open && isEdit,
    });

  const formTemplate = isEdit ? loadedTemplate : null;
  const sessionKey = isEdit
    ? `${template?.id ?? "new"}-${formTemplate ? "loaded" : "pending"}`
    : "new";
  const canCloseRef = useRef<() => boolean>(() => true);
  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next && !canCloseRef.current()) return;
      onOpenChange(next);
    },
    [onOpenChange],
  );

  const loadFailed = open && isEdit && !isTemplatePending && !formTemplate;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {loadFailed ? (
        <DialogContent size="medium" className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              <Trans>Could not load template</Trans>
            </DialogTitle>
            <DialogDescription>
              <Trans>Try again or close and reopen the editor.</Trans>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              text={t`Close`}
            />
          </DialogFooter>
        </DialogContent>
      ) : null}
      {open && !loadFailed ? (
        <DialogForm
          key={sessionKey}
          organizationId={organizationId}
          orgName={organizationName}
          template={formTemplate}
          isLoading={isTemplatePending}
          onOpenChange={onOpenChange}
          canCloseRef={canCloseRef}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}
