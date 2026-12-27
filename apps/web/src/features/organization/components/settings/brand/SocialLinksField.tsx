"use client";

import { useCallback, useEffect, useMemo, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import * as z from "zod";

import { Button } from "@hvelv/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@hvelv/ui/components/form";
import { Input } from "@hvelv/ui/components/input";

import {
  FACEBOOK,
  INSTAGRAM,
  LINKEDIN,
  URL,
  X,
  YOUTUBE,
} from "@/lib/i18n/globalTerms";

const SOCIAL_LINK_KEYS = [
  "twitter",
  "linkedin",
  "facebook",
  "instagram",
  "youtube",
] as const;

type SocialLinkKey = (typeof SOCIAL_LINK_KEYS)[number];

type SocialLinks = Partial<Record<SocialLinkKey, string>>;

interface SocialLinksOutcome {
  success: boolean;
  error?: string | undefined;
  suppressToast?: boolean | undefined;
}

function formValuesToSocialLinks(
  values: Partial<Record<SocialLinkKey, string | undefined>>,
): SocialLinks {
  const result: SocialLinks = {};
  for (const key of SOCIAL_LINK_KEYS) {
    const v = values[key];
    if (typeof v === "string" && v.trim() !== "") {
      result[key] = v.trim();
    }
  }
  return result;
}

function getDefaultFormValues(
  value: SocialLinks | null | undefined,
): Record<SocialLinkKey, string> {
  return SOCIAL_LINK_KEYS.reduce(
    (acc, key) => ({ ...acc, [key]: value?.[key] ?? "" }),
    {} as Record<SocialLinkKey, string>,
  );
}

interface SocialLinksFieldProps {
  defaultValue?: SocialLinks | null | undefined;
  onSubmit: (socialLinks: SocialLinks) => Promise<SocialLinksOutcome>;
  disabled?: boolean | undefined;
  isLoading?: boolean | undefined;
}

export function SocialLinksField({
  defaultValue,
  onSubmit,
  disabled = false,
  isLoading = false,
}: SocialLinksFieldProps) {
  const { t } = useLingui();
  const [isPending, startTransition] = useTransition();
  const fieldDisabled = disabled || isPending || isLoading;

  const socialPlatformLabels = useMemo(
    () =>
      ({
        twitter: {
          label: X,
          placeholder: "https://x.com/...",
        },
        linkedin: {
          label: LINKEDIN,
          placeholder: "https://linkedin.com/...",
        },
        facebook: {
          label: FACEBOOK,
          placeholder: "https://facebook.com/...",
        },
        instagram: {
          label: INSTAGRAM,
          placeholder: "https://instagram.com/...",
        },
        youtube: {
          label: YOUTUBE,
          placeholder: "https://youtube.com/...",
        },
      }) satisfies Record<
        SocialLinkKey,
        { label: string; placeholder: string }
      >,
    [],
  );

  const socialLinksFormSchema = useMemo(
    () =>
      z.object({
        twitter: z
          .string()
          .optional()
          .refine(
            (v) => !v || v.trim() === "" || z.url().safeParse(v.trim()).success,
            { error: t`Enter a valid ${URL}` },
          ),
        linkedin: z
          .string()
          .optional()
          .refine(
            (v) => !v || v.trim() === "" || z.url().safeParse(v.trim()).success,
            { error: t`Enter a valid ${URL}` },
          ),
        facebook: z
          .string()
          .optional()
          .refine(
            (v) => !v || v.trim() === "" || z.url().safeParse(v.trim()).success,
            { error: t`Enter a valid ${URL}` },
          ),
        instagram: z
          .string()
          .optional()
          .refine(
            (v) => !v || v.trim() === "" || z.url().safeParse(v.trim()).success,
            { error: t`Enter a valid ${URL}` },
          ),
        youtube: z
          .string()
          .optional()
          .refine(
            (v) => !v || v.trim() === "" || z.url().safeParse(v.trim()).success,
            { error: t`Enter a valid ${URL}` },
          ),
      }),
    [t],
  );

  type SocialLinksValues = z.infer<typeof socialLinksFormSchema>;

  const defaultValues = useMemo(
    () => getDefaultFormValues(defaultValue ?? null),
    [defaultValue],
  );

  const form = useForm<SocialLinksValues>({
    resolver: zodResolver(socialLinksFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (!form.formState.isDirty) {
      form.reset(defaultValues);
    }
  }, [form, defaultValues, form.formState.isDirty]);

  const { isDirty } = form.formState;

  const handleSubmit = useCallback(
    (data: SocialLinksValues) => {
      startTransition(async () => {
        try {
          const socialLinks = formValuesToSocialLinks(data);
          const result = await onSubmit(socialLinks);
          if (result.success) {
            if (!result.suppressToast) {
              toast.success(t`Social links updated`);
            }
            form.reset(data, { keepDefaultValues: false });
          } else {
            toast.error(result.error ?? t`Failed to update social links`);
          }
        } catch (error) {
          console.error("Error updating social links:", error);
          toast.error(t`Failed to update social links`);
        }
      });
    },
    [onSubmit, form, t],
  );

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">{t`Social links`}</CardTitle>
        <CardDescription className="text-xs">
          {t`Add your profile ${URL}s. They will appear in the viewer navbar. Leave blank to hide.`}
        </CardDescription>
      </CardHeader>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <CardContent className="flex flex-col gap-4 border-b px-6 py-4 last:border-none">
            {SOCIAL_LINK_KEYS.map((platformKey) => {
              const { label, placeholder } = socialPlatformLabels[platformKey];
              return (
                <FormField
                  key={platformKey}
                  control={form.control}
                  name={platformKey}
                  render={({ field }) => (
                    <FormItem className="flex flex-col gap-2 md:grid md:grid-cols-12">
                      <FormLabel className="text-sm md:col-span-4">
                        {label}
                      </FormLabel>
                      <div className="flex flex-col gap-1 md:col-span-8">
                        <FormControl>
                          <Input
                            {...field}
                            value={field.value ?? ""}
                            placeholder={placeholder}
                            disabled={fieldDisabled}
                            aria-busy={isLoading || undefined}
                          />
                        </FormControl>
                        <FormMessage />
                      </div>
                    </FormItem>
                  )}
                />
              );
            })}
          </CardContent>
          <CardFooter className="flex items-center justify-end px-6 py-2">
            <Button
              type="submit"
              disabled={isPending || fieldDisabled || !isDirty}
              loading={isPending}
              text={isPending ? t`Saving` : t`Save changes`}
            />
          </CardFooter>
        </form>
      </Form>
    </Card>
  );
}
