"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { useDebounce, useDebouncedCallback } from "use-debounce";
import { z } from "zod";

import { authClient, type Organization } from "@/features/auth";
import { ApiRequestError } from "@/lib/api/clientErrors";
import { fetcherSchema } from "@/lib/fetcher";
import {
  orgFormSchema,
  type OrgValues,
} from "@/lib/schemas/organizationSchema";
import {
  DEFAULT_REGION,
  REGION_CODES,
  type RegionCode,
} from "@/lib/utils/regionMapping";
import { generateSlug } from "@/lib/utils/text/slug";

import { startOnboarding } from "../switcher/startOnboarding";
import { useFormMessages } from "../switcher/useFormMessages";
import { createOrgFromForm, type OrgInput } from "./createOrgFromForm";

type OrgFormOptions = {
  create: (input: OrgInput) => Promise<Organization | null>;
  onRegionChange?: ((region: RegionCode) => void) | undefined;
  onCreated?: (() => void) | undefined;
};

export function useOrgForm({
  create,
  onRegionChange,
  onCreated,
}: OrgFormOptions) {
  const { t, i18n } = useLingui();
  const formMessages = useFormMessages();
  const organizationFormSchema = useMemo(
    () => orgFormSchema(formMessages.validation),
    [formMessages.validation],
  );

  const form = useForm<OrgValues>({
    resolver: zodResolver(organizationFormSchema),
    defaultValues: {
      workspaceName: "",
      workspaceSlug: "",
      region: DEFAULT_REGION,
      industryType: "",
      customIndustryType: "",
    },
    mode: "onChange",
    reValidateMode: "onBlur",
  });

  const workspaceName = form.watch("workspaceName");
  const workspaceSlug = form.watch("workspaceSlug");
  const industryType = form.watch("industryType");
  const [isSlugEdited, setIsSlugEdited] = useState(false);
  const [isLoadingRegion, setIsLoadingRegion] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [debouncedSlug] = useDebounce(workspaceSlug, 500);

  const isSlugEditedRef = useRef(isSlugEdited);
  useEffect(() => {
    isSlugEditedRef.current = isSlugEdited;
  }, [isSlugEdited]);

  const syncSlugFromWorkspaceName = useDebouncedCallback((name: string) => {
    if (isSlugEditedRef.current || !name.trim()) return;
    const next = generateSlug(name);
    form.setValue("workspaceSlug", next, {
      shouldValidate: true,
      shouldDirty: true,
    });
  }, 300);

  const applySuggestedRegion = useEffectEvent((suggestedRegion: RegionCode) => {
    if (!form.formState.dirtyFields.region) {
      form.setValue("region", suggestedRegion, {
        shouldValidate: false,
        shouldDirty: false,
      });
      onRegionChange?.(suggestedRegion);
    }
    setIsLoadingRegion(false);
  });

  const finishRegionLoadWithError = useEffectEvent(() => {
    onRegionChange?.(DEFAULT_REGION);
    setIsLoadingRegion(false);
  });

  useEffect(() => {
    let cancelled = false;
    const wasCancelled = (): boolean => cancelled;
    void (async () => {
      try {
        const { region: suggestedRegion } = await fetcherSchema(
          "/api/region/suggest",
          z.looseObject({ region: z.enum(REGION_CODES) }),
        );
        if (wasCancelled()) return;
        applySuggestedRegion(suggestedRegion);
      } catch (error) {
        console.error("Error fetching suggested region:", error);
        if (!wasCancelled()) finishRegionLoadWithError();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Freeze the probe on submit: activateOrg() clears the cache after set-active,
  // and a mounted observer would refetch this against the now-taken slug (400).
  const slugCheckEnabled = debouncedSlug.length >= 2 && !isSubmitting;
  /* eslint-disable @tanstack/query/exhaustive-deps -- locale is in the key; t is only used for an error message */
  const slugQuery = useQuery<boolean>({
    queryKey: ["org-slug-check", debouncedSlug, i18n.locale],
    queryFn: slugCheckEnabled
      ? async () => {
          const { data, error } = await authClient.organization.checkSlug({
            slug: debouncedSlug,
          });
          if (error) {
            throw new ApiRequestError({
              message: error.message ?? t`Slug check failed`,
              status: typeof error.status === "number" ? error.status : 400,
            });
          }
          return data.status;
        }
      : skipToken,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */
  const isCheckingSlug = slugCheckEnabled && slugQuery.isFetching;
  const slugAvailable: boolean | null = !slugCheckEnabled
    ? true
    : slugQuery.error
      ? null
      : (slugQuery.data ?? null);

  const {
    onChange: nameOnChange,
    onBlur: nameOnBlur,
    ref: nameRef,
    name: nameFieldName,
  } = form.register("workspaceName");

  const {
    onChange: slugOnChange,
    onBlur: slugOnBlur,
    ref: slugRef,
    name: slugFieldName,
  } = form.register("workspaceSlug");

  const finishSubmitting = () => {
    submittingRef.current = false;
    setIsSubmitting(false);
  };

  const onSubmit = async (values: OrgValues) => {
    // A second click while activation is pending would re-arm the probe after
    // the cache clear, so keep submit idempotent until the form unmounts.
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const organization = await createOrgFromForm(create, values);
      if (!organization?.id) {
        console.error(
          "Failed to create organization: No organization returned",
        );
        setSubmitError(formMessages.creationFailed);
        finishSubmitting();
        return;
      }
      onCreated?.();
      const onboarded = await startOnboarding(organization.id, i18n);
      // Activation can fail without throwing; let the user retry the slug then.
      if (!onboarded) finishSubmitting();
    } catch (error) {
      console.error("Organization creation error:", error);
      setSubmitError(formMessages.creationFailed);
      finishSubmitting();
    }
  };

  return {
    form,
    formMessages,
    nameField: {
      onChange: nameOnChange,
      onBlur: nameOnBlur,
      ref: nameRef,
      name: nameFieldName,
    },
    slugField: {
      onChange: slugOnChange,
      onBlur: slugOnBlur,
      ref: slugRef,
      name: slugFieldName,
    },
    workspaceName,
    workspaceSlug,
    industryType,
    isSlugEdited,
    setSlugEdited: setIsSlugEdited,
    isLoadingRegion,
    isSlugAvailable: slugAvailable,
    isCheckingSlug,
    isSubmitting,
    submitError,
    syncSlugFromWorkspaceName,
    onSubmit,
  };
}
