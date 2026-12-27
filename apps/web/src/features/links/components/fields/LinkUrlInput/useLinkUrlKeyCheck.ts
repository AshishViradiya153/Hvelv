"use client";

import { useCallback } from "react";
import { useLingui } from "@lingui/react/macro";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  useFormState,
  useWatch,
  type Control,
  type FieldValues,
  type Path,
} from "react-hook-form";
import { useDebounce } from "use-debounce";

import { msgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { validateLinkSlug } from "@/features/links/shared/utils/linkSlugValidation.ts";
import { checkSlugAvailability } from "@/features/organization";

import {
  getAppDomainHostname,
  type Domain,
  type LinkUrlValues,
} from "./linkUrlValues";

interface LinkUrlKeyCheckOptions<TValues extends FieldValues & LinkUrlValues> {
  control: Control<TValues>;
  linkId?: string | undefined;
  domains: Domain[];
}

type KeyAvailability = { available: boolean | null; error: string | null };
const NO_AVAILABILITY: KeyAvailability = { available: null, error: null };

export function useLinkUrlKeyCheck<
  TValues extends FieldValues & LinkUrlValues,
>({ control, linkId, domains }: LinkUrlKeyCheckOptions<TValues>) {
  const { i18n } = useLingui();
  const tr = msgTr(i18n);
  const queryClient = useQueryClient();
  const availableDomains = domains.filter(
    (domain) => domain.verified && !domain.archived,
  );

  const keyValue =
    (useWatch({ control, name: "key" as Path<TValues> }) as
      string | undefined) || "";
  const [debouncedKey] = useDebounce(keyValue, 500);

  const { dirtyFields } = useFormState({
    control,
    name: "key" as Path<TValues>,
  });

  const isKeyDirty = Boolean(
    (dirtyFields as { key?: unknown } | undefined)?.key,
  );

  const selectedDomainId = useWatch({
    control,
    name: "domainId" as Path<TValues>,
  }) as string | undefined;
  const selectedDomain = availableDomains.find(
    (availableDomain) => availableDomain.id === selectedDomainId,
  );
  const isDefaultAppDomain = !selectedDomainId;

  const domainSlugForCheck = isDefaultAppDomain
    ? getAppDomainHostname()
    : selectedDomain?.slug;

  const trimmedKey =
    typeof debouncedKey === "string" ? debouncedKey.trim() : "";
  const slugError = trimmedKey ? validateLinkSlug(trimmedKey) : null;
  const validationError = slugError ? tr(slugError) : null;
  const shouldCheckSlugAvailability = !linkId || isKeyDirty;
  const checkEnabled = Boolean(
    trimmedKey &&
    !validationError &&
    domainSlugForCheck &&
    shouldCheckSlugAvailability,
  );

  const queryKey = [
    "link-slug-availability",
    domainSlugForCheck ?? "",
    trimmedKey,
    linkId ?? "",
    i18n.locale,
  ] as const;

  /* eslint-disable @tanstack/query/exhaustive-deps -- locale is in the key; the i18n instance itself is stable */
  const query = useQuery<KeyAvailability>({
    queryKey,
    queryFn: async () => {
      try {
        return await checkSlugAvailability(
          trimmedKey,
          domainSlugForCheck ?? "",
          linkId,
          tr,
        );
      } catch {
        return NO_AVAILABILITY;
      }
    },
    enabled: checkEnabled,
    placeholderData: keepPreviousData,
    retry: false,
  });
  /* eslint-enable @tanstack/query/exhaustive-deps */

  let keyAvailability: KeyAvailability = NO_AVAILABILITY;
  if (validationError) {
    keyAvailability = { available: false, error: validationError };
  } else if (checkEnabled && query.data) {
    keyAvailability = query.data;
  }

  const resetKeyAvailability = useCallback(() => {
    // Evict (not poison): the next check of this slug must refetch.
    queryClient.removeQueries({
      queryKey: [
        "link-slug-availability",
        domainSlugForCheck ?? "",
        trimmedKey,
        linkId ?? "",
        i18n.locale,
      ] as const,
      exact: true,
    });
  }, [queryClient, domainSlugForCheck, trimmedKey, linkId, i18n]);

  const showKeyStatus =
    typeof keyValue === "string" && keyValue.trim().length >= 1;

  const shouldShowKeyStatus = !linkId || isKeyDirty;

  return {
    availableDomains,
    keyValue,
    isCheckingKey: checkEnabled && query.isFetching,
    keyAvailability,
    showKeyStatus,
    shouldShowKeyStatus,
    resetKeyAvailability,
  };
}
