/* @license Enterprise */

"use client";

import { useCallback, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trans, useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";
import { Button } from "@hvelv/ui/components/button";
import { Form } from "@hvelv/ui/components/form";
import { Plus } from "@hvelv/ui/components/icons";
import { Kbd, KbdGroup } from "@hvelv/ui/components/kbd";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";

import {
  lockIcon,
  useAdvancedGate,
  type AdvancedGate,
} from "@/features/billing";
import { useOrganization } from "@/features/organization";
import { createWatermarkOptimistic } from "@/features/viewer";
import { voidCallback } from "@/lib/utils/voidCallback";
import {
  watermarkConfigFormDefaults,
  watermarkConfigSchema,
  type WatermarkValues,
} from "@/lib/utils/watermark/watermarkConfigSchemas";

import { WatermarkSheetContent } from "./WatermarkSheetContent";

interface CreateWatermarkButtonProps {
  onSuccess?: ((data?: { id: string; name: string }) => void) | undefined;
  variant?: "default" | "outline" | "ghost" | "link" | undefined;
  size?: "default" | "sm" | "lg" | "icon" | undefined;
  text?: React.ReactNode | undefined;
  /** When provided by a parent, reuse that gate (avoids duplicate dialogs). */
  gate?: AdvancedGate | undefined;
}

const CREATE_WATERMARK_KBD = (
  <KbdGroup>
    <Kbd>S</Kbd>
  </KbdGroup>
);

export function CreateWatermarkButton({
  onSuccess,
  variant = "default",
  size = "sm",
  text,
  gate,
}: CreateWatermarkButtonProps) {
  const { t, i18n } = useLingui();
  const tr = useMemo(() => msgTr(i18n), [i18n]);
  const params = useParams();
  const organizationSlug =
    params["slug"] != null ? String(params["slug"]) : undefined;
  const { organization } = useOrganization({
    organizationSlug: organizationSlug || "",
    enabled: !!organizationSlug,
  });
  const organizationId = organization?.id ?? "";
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const ownGate = useAdvancedGate(
    organizationSlug ?? "",
    "linkSecure",
    gate == null && Boolean(organizationSlug),
  );
  const wmGate = gate ?? ownGate;

  const defaultButtonText = text ?? <Trans>Create Watermark Config</Trans>;

  const form = useForm<WatermarkValues>({
    resolver: zodResolver(watermarkConfigSchema),
    defaultValues: watermarkConfigFormDefaults,
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const handleSubmit = useCallback(
    (data: WatermarkValues) => {
      wmGate.guard(
        voidCallback(async () => {
          if (!organizationId || !organizationSlug) {
            form.setError("root", {
              message: t`Organization is required`,
            });
            return;
          }

          setIsPending(true);
          try {
            const { sync } = await createWatermarkOptimistic(
              organizationSlug,
              organizationId,
              data,
              tr,
            );

            // Confirm before celebrating: reset/close/toast only after the
            // server ack, or a failed sync strands the user with a lost form
            // behind an already-closed sheet and a success toast.
            const result = await sync;
            if (result.ok) {
              form.reset();
              toast.success(t`Watermark configuration created successfully`);
              setIsSheetOpen(false);
              onSuccess?.({ id: result.data.id, name: result.data.name });
            } else if (!result.cancelled) {
              toast.error(result.error);
            }
          } catch (error) {
            console.error("Error creating watermark config:", error);
            form.setError("root", {
              message:
                error instanceof Error
                  ? error.message
                  : t`Failed to create watermark config`,
            });
          } finally {
            setIsPending(false);
          }
        }),
      );
    },
    [form, onSuccess, organizationId, organizationSlug, t, tr, wmGate],
  );

  const handleClose = () => {
    if (isPending) return;
    form.reset();
    setIsSheetOpen(false);
  };

  const handleOpenSheet = useCallback(() => {
    wmGate.guard(() => setIsSheetOpen(true));
  }, [wmGate]);

  useKeyboardShortcut("s", handleOpenSheet, {
    priority: 1,
    enabled: wmGate.dataReady,
  });

  if (!organizationSlug) {
    return null;
  }

  return (
    <>
      <Button
        variant={variant}
        size={size}
        text={defaultButtonText}
        icon={lockIcon(wmGate.locked, <Plus className="h-4 w-4" />)}
        onClick={handleOpenSheet}
        disabled={!wmGate.dataReady}
        shortcut={CREATE_WATERMARK_KBD}
      />

      <Form {...form}>
        <WatermarkSheetContent
          form={form}
          isSheetOpen={isSheetOpen}
          onClose={handleClose}
          onSubmit={form.handleSubmit(handleSubmit)}
          isPending={isPending}
          mode="create"
        />
      </Form>
      {gate == null ? wmGate.LimitDialog : null}
    </>
  );
}
