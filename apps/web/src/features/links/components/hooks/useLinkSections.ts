"use client";

import { useCallback, useState } from "react";
import { useLingui } from "@lingui/react/macro";
import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";

import { asDataroomId, asOrganizationId } from "@hvelv/shared/lib/ids";

import { createBoardSection } from "@/lib/actions/board";
import { listLinkSections } from "@/lib/actions/link";
import { readActionError } from "@/lib/api/clientErrors";

export type LinkSectionOption = {
  id: string;
  name: string;
};

interface LinkSectionOptionsArgs {
  enabled: boolean;
  organizationId?: string | undefined;
  dataRoomId?: string | null | undefined;
}

type SectionsData = {
  sections: LinkSectionOption[];
  total: number;
};

const EMPTY_SECTIONS: LinkSectionOption[] = [];

function useLinkSections({
  enabled,
  organizationId,
  dataRoomId,
}: LinkSectionOptionsArgs) {
  const { t } = useLingui();
  const queryClient = useQueryClient();

  const scopeReady = Boolean(enabled && organizationId && dataRoomId);

  const query = useQuery<SectionsData>({
    queryKey: scopeReady
      ? ["link-sections", organizationId, dataRoomId]
      : ["link-sections", "disabled"],
    queryFn: scopeReady
      ? async () => {
          if (!organizationId || !dataRoomId) {
            throw new Error("Organization required");
          }
          const result = await listLinkSections({
            organizationId: asOrganizationId(organizationId),
            dataRoomId: asDataroomId(dataRoomId),
          });
          if (!result.success) {
            throw new Error(readActionError(result)?.message ?? "");
          }
          return {
            sections: result.data.sections,
            total: result.data.total,
          };
        }
      : skipToken,
    staleTime: 60_000,
  });

  // Stable empty identity: a fresh `[]` would retrigger the render-phase
  // sync in useLinkSectionAttachment forever while the query is pending.
  const options = query.data?.sections ?? EMPTY_SECTIONS;
  const totalSections = query.data?.total ?? options.length;

  const createSection = useCallback(
    async (
      name: string,
    ): Promise<
      | { ok: true; section: LinkSectionOption }
      | { ok: false; error?: string | undefined }
    > => {
      if (!organizationId || !dataRoomId) {
        return { ok: false, error: t`Organization required` };
      }
      const trimmed = name.trim();
      if (!trimmed) {
        return { ok: false, error: t`Enter a section name` };
      }

      const result = await createBoardSection({
        organizationId,
        dataRoomId,
        name: trimmed,
      });
      if (!result.success) {
        return {
          ok: false,
          error: result.error || t`Failed to create section`,
        };
      }

      const section = { id: result.data.id, name: result.data.name };
      if (!query.data) {
        // List never loaded: writing cache would fake a loaded state with
        // only this section. Invalidate so the real list loads instead.
        void queryClient.invalidateQueries({
          queryKey: ["link-sections", organizationId, dataRoomId],
        });
        return { ok: true, section };
      }
      if (scopeReady) {
        queryClient.setQueryData<SectionsData>(
          ["link-sections", organizationId, dataRoomId],
          (current) => {
            const sections = current?.sections ?? [];
            if (sections.some((s) => s.id === section.id)) return current;
            return {
              sections: [...sections, section],
              total: (current?.total ?? sections.length) + 1,
            };
          },
        );
      }
      return { ok: true, section };
    },
    [organizationId, dataRoomId, query.data, queryClient, scopeReady, t],
  );

  return {
    options,
    totalSections,
    loaded: query.isSuccess,
    loading: scopeReady && query.isPending,
    loadError: query.error
      ? query.error instanceof Error && query.error.message
        ? query.error.message
        : t`Failed to load`
      : null,
    createSection,
  };
}

interface LinkSectionAttachmentArgs extends LinkSectionOptionsArgs {
  initialSectionIds?: string[] | undefined;
}

export function useLinkSectionAttachment({
  initialSectionIds = [],
  ...optionsArgs
}: LinkSectionAttachmentArgs) {
  const { options, totalSections, loaded, loading, loadError, createSection } =
    useLinkSections(optionsArgs);

  const [sectionIds, setSectionIds] = useState<string[]>(initialSectionIds);

  const optionsIdentity = options;
  const [prevSync, setPrevSync] = useState({ loaded, optionsIdentity });
  if (
    prevSync.loaded !== loaded ||
    prevSync.optionsIdentity !== optionsIdentity
  ) {
    setPrevSync({ loaded, optionsIdentity });
    if (loaded) {
      const allowed = new Set(options.map((s) => s.id));
      setSectionIds((current) => {
        if (current.length === 0) return current;
        const next = current.filter((id) => allowed.has(id));
        return next.length === current.length ? current : next;
      });
    }
  }

  const reset = useCallback(() => {
    setSectionIds([]);
  }, []);

  const hydrate = useCallback(
    (raw: string[] | null | undefined) => {
      const next = Array.isArray(raw)
        ? raw.map((id) => id.trim()).filter(Boolean)
        : [];
      if (next.length === 0) {
        setSectionIds([]);
        return;
      }
      if (!loaded) {
        setSectionIds(next);
        return;
      }
      const allowed = new Set(options.map((s) => s.id));
      setSectionIds(next.filter((id) => allowed.has(id)));
    },
    [loaded, options],
  );

  return {
    options,
    totalSections,
    loaded,
    loading,
    loadError,
    sectionIds,
    setSectionIds,
    createSection,
    reset,
    hydrate,
  };
}
