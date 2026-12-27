"use client";

import { useCallback, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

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
import { FileCsv, Plus } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { type TagOption } from "@hvelv/ui/components/tagMultiSelect";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import { ActionSplitButton } from "@/components/common/ActionSplitButton";
import { RichMenuItem } from "@/components/common/RichMenuItem";
import { PowerIcon, usePlanResourceGate } from "@/features/billing";
import { useOrg } from "@/features/organization";
import { createTagOptimistic } from "@/features/tags/client";
import useTags from "@/features/tags/hooks/useTags";

import { ImportTagsModal } from "./ImportTagsModal";
import { TagColorPicker } from "./TagColorPicker";

type TagValues = {
  name: string;
  color?: string | undefined;
};

interface CreateTagButtonProps {
  organizationSlug: string;
  onTagCreated?: ((tag: TagOption) => void) | undefined;
  compact?: boolean | undefined;
  iconOnly?: boolean | undefined;
}

export function CreateTagButton({
  organizationSlug,
  onTagCreated,
  compact = false,
  iconOnly = false,
}: CreateTagButtonProps) {
  const { t } = useLingui();
  const { organizationId } = useOrg();
  const [isOpen, setIsOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const shortcutsEnabled = !compact && !iconOnly;

  const { total: tagsTotal, isPending: tagsIsPending } = useTags({
    organizationSlug,
  });
  const { guard, dataReady, atCapacity, showLimit, LimitDialog } =
    usePlanResourceGate({
      organizationSlug,
      resource: "tags",
      count: tagsTotal,
      countIsPending: Boolean(tagsIsPending),
    });

  const createTagSchema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .min(1, t`Name is required`)
          .max(255, t`Name is too long`),
        color: z.string().optional(),
      }),
    [t],
  );

  const handleOpenDialog = useCallback(() => {
    guard(() => setIsOpen(true));
  }, [guard]);

  // Import is not capacity-guarded up front (folder-button parity): an
  // all-duplicates import creates nothing, and the server charges the cap
  // only for new tags, so at-capacity users get the precise error on submit.
  const handleOpenImport = useCallback(() => {
    setIsImportOpen(true);
  }, []);

  useKeyboardShortcut("t", handleOpenDialog, {
    priority: 1,
    enabled: shortcutsEnabled && dataReady,
  });
  useKeyboardShortcut("i", handleOpenImport, {
    priority: 1,
    enabled: shortcutsEnabled && dataReady,
  });

  const form = useForm<TagValues>({
    resolver: zodResolver(createTagSchema),
    defaultValues: {
      name: "",
      color: undefined,
    },
  });

  const onSubmit = async (data: TagValues) => {
    if (atCapacity) {
      showLimit();
      return;
    }
    if (!organizationId) {
      toast.error(t`Organization is required`);
      return;
    }

    const { sync } = await createTagOptimistic(
      organizationSlug,
      organizationId,
      {
        name: data.name,
        color: data.color ?? null,
      },
    );

    // Success UI follows the settled sync: an immediate toast lied when
    // the server rejected the create (error toast right after).
    const result = await sync;
    if (!result.ok) {
      if (!result.cancelled) {
        toast.error(result.message ? t(result.message) : result.error);
      }
      return;
    }

    toast.success(t`Tag created`);
    form.reset();
    setIsOpen(false);
    onTagCreated?.({
      id: result.data.id,
      name: result.data.name,
      color: result.data.color || undefined,
    });
  };

  const createIcon = atCapacity ? (
    <PowerIcon className="h-4 w-4" />
  ) : (
    <Plus className="h-4 w-4" />
  );

  return (
    <>
      <span
        className={
          iconOnly
            ? "inline-flex [&_button]:size-6"
            : compact
              ? "inline-flex [&_button]:h-7"
              : "inline-flex"
        }
      >
        <ActionSplitButton
          variant={compact || iconOnly ? "ghost" : "default"}
          size={iconOnly ? "icon" : "sm"}
          disabled={!dataReady}
          showMenu
          menuAriaLabel={t`More create tag options`}
          primary={{
            onClick: handleOpenDialog,
            icon: createIcon,
            text: iconOnly ? undefined : compact ? t`Create` : t`Create Tag`,
            tooltip: iconOnly
              ? atCapacity
                ? t`Upgrade to create more tags`
                : t`Create tag`
              : undefined,
            "aria-label": iconOnly ? t`Create tag` : undefined,
            shortcut: shortcutsEnabled ? (
              <KbdGroup>
                <Kbd>T</Kbd>
              </KbdGroup>
            ) : undefined,
          }}
          menuContent={
            <RichMenuItem
              icon={<FileCsv />}
              title={t`Import from CSV`}
              description={t`Create tags from a spreadsheet`}
              onSelect={handleOpenImport}
              right={shortcutsEnabled ? <Kbd>I</Kbd> : undefined}
            />
          }
        />
      </span>
      {isImportOpen ? (
        <ImportTagsModal
          organizationSlug={organizationSlug}
          organizationId={organizationId ?? ""}
          open={isImportOpen}
          onOpenChange={setIsImportOpen}
          onSuccess={(summary) => {
            for (const tag of summary.created) {
              onTagCreated?.({
                id: tag.id,
                name: tag.name,
                color: tag.color || undefined,
              });
            }
          }}
        />
      ) : null}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              <Trans>Create Tag</Trans>
            </DialogTitle>
            <DialogDescription className="sr-only">
              <Trans>
                Create a new tag to organize your content and links.
              </Trans>
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <DialogSection className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Tag Name</Trans>
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t`e.g., Important, Review, etc.`}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="color"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        <Trans>Color (Optional)</Trans>
                      </FormLabel>
                      <FormControl>
                        <TagColorPicker
                          value={field.value}
                          onValueChange={(value) =>
                            field.onChange(value ?? undefined)
                          }
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </DialogSection>
              <DialogFooter>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    form.reset();
                  }}
                  text={t`Cancel`}
                />
                <Button type="submit" text={t`Create Tag`} />
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      {LimitDialog}
    </>
  );
}
