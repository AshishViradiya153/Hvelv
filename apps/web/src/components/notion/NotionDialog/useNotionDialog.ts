"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { parsePageId } from "notion-utils";
import { useForm } from "react-hook-form";
import * as z from "zod";

export type NotionValues = { notionUrl: string };

export function useNotionDialog({ onClose }: { onClose: () => void }) {
  const { t } = useLingui();

  const notionUrlSchema = useMemo(
    () =>
      z.object({
        notionUrl: z
          .string()
          .min(1, t`Notion URL is required`)
          .check(z.url(t`Please enter a valid URL`))
          .refine(
            // parsePageId returns undefined (never throws) on no-match.
            (url) => Boolean(parsePageId(url)),
            t`Please enter a valid Notion page URL`,
          ),
      }),
    [t],
  );

  const [isCheckingNotionUrl, setIsCheckingNotionUrl] = useState(false);
  const [isNotionUrlPublic, setIsNotionUrlPublic] = useState<boolean | null>(
    null,
  );

  const form = useForm<NotionValues>({
    resolver: zodResolver(notionUrlSchema),
    defaultValues: {
      notionUrl: "",
    },
    mode: "onSubmit",
    reValidateMode: "onBlur",
  });

  const checkNotionUrlAccessibility = useCallback(async (url: string) => {
    if (!url || url.length < 10) {
      setIsNotionUrlPublic(null);
      return;
    }

    setIsCheckingNotionUrl(true);
    try {
      const pageId = parsePageId(url);

      if (!pageId) {
        setIsNotionUrlPublic(false);
        return;
      }
      setIsNotionUrlPublic(true);
    } catch {
      setIsNotionUrlPublic(false);
    } finally {
      setIsCheckingNotionUrl(false);
    }
  }, []);

  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const watchedUrl = form.watch("notionUrl");

  useEffect(() => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    if (watchedUrl && watchedUrl.length >= 10) {
      debounceTimeoutRef.current = setTimeout(() => {
        void checkNotionUrlAccessibility(watchedUrl);
      }, 500);
    } else {
      setIsNotionUrlPublic(null);
    }

    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, [watchedUrl, checkNotionUrlAccessibility]);

  const handleClose = () => {
    form.reset();
    setIsNotionUrlPublic(null);
    onClose();
  };

  return {
    form,
    isCheckingNotionUrl,
    isNotionUrlPublic,
    handleClose,
  };
}
