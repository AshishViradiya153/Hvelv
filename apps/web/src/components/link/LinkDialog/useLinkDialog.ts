"use client";

import { useCallback, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import * as z from "zod";

import { validateLinkUrl } from "@/lib/link/validateLinkUrl";

export type LinkValues = { linkUrl: string; linkName: string };

export function useLinkDialog({ onClose }: { onClose: () => void }) {
  const { t } = useLingui();

  // Name defaults to the domain: one schema fits create and version mode.
  const linkFormSchema = useMemo(
    () =>
      z.object({
        linkUrl: z
          .string()
          .min(1, t`Link URL is required`)
          .refine(
            (url) => validateLinkUrl(url).success,
            t`Enter a valid URL (https://…)`,
          ),
        linkName: z.string().max(255),
      }),
    [t],
  );

  const form = useForm<LinkValues>({
    resolver: zodResolver(linkFormSchema),
    defaultValues: {
      linkUrl: "",
      linkName: "",
    },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const handleClose = useCallback(() => {
    form.reset();
    onClose();
  }, [form, onClose]);

  return {
    form,
    handleClose,
  };
}
