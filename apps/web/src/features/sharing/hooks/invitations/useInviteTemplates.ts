"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import {
  inviteTemplatePath,
  inviteTemplatesPath,
} from "@/features/sharing/shared/invitations/apiPaths.ts";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import {
  inviteTemplateMetaSchema,
  inviteTemplateSchema,
  type InviteTemplate,
  type InviteTemplateMeta,
} from "@/lib/types/inviteTemplate";

const EMPTY_TEMPLATES: InviteTemplateMeta[] = [];

type ListOptions = {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  enabled?: boolean | undefined;
};

type InviteTemplatesPayload = {
  templates: InviteTemplateMeta[] | InviteTemplate[];
};

const inviteTemplatePayloadSchema = z.object({
  templates: z.array(
    inviteTemplateMetaSchema.extend({
      subject: z.exactOptional(z.string()),
      body: z.exactOptional(z.string()),
    }),
  ),
});

const inviteTemplatePayloadResponseSchema = z
  .object({ data: inviteTemplatePayloadSchema })
  .transform((v) => v.data);
const inviteTemplateResponseSchema = z
  .object({ data: inviteTemplateSchema })
  .transform((v) => v.data);

type InviteTemplates<WithContent extends boolean> = {
  templates: WithContent extends true ? InviteTemplate[] : InviteTemplateMeta[];
  isPending: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: UseQueryResult<InviteTemplatesPayload>["refetch"];
};

export function useInviteTemplates<const WithContent extends boolean = false>({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  withContent = false as WithContent,
  enabled = true,
}: ListOptions & {
  withContent?: WithContent | undefined;
}): InviteTemplates<WithContent> {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && (organizationSlug || organizationId)
      ? inviteTemplatesPath(organizationSlug ?? "", {
          withContent: Boolean(withContent),
        })
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, isFetching, refetch } = useQuery({
    ...apiQueryOptions<InviteTemplatesPayload>(
      key,
      "invite-templates",
      (url, init) =>
        fetcherSchema(url, inviteTemplatePayloadResponseSchema, init),
    ),
  });

  return {
    templates: (data?.templates ??
      EMPTY_TEMPLATES) as InviteTemplates<WithContent>["templates"],
    isPending: queryPending(key, data, error),
    isFetching,
    error,
    refetch,
  };
}

export function useInviteTemplate({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  templateId,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  templateId: string;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const key = orgDataKey(
    enabled && (organizationSlug || organizationId) && templateId
      ? inviteTemplatePath(organizationSlug ?? "", templateId)
      : null,
    organizationSlug,
    organizationId,
  );

  const { data, error, refetch } = useQuery({
    ...apiQueryOptions<InviteTemplate>(key, "invite-template", (url, init) =>
      fetcherSchema(url, inviteTemplateResponseSchema, init),
    ),
  });

  return {
    template: data ?? null,
    isPending: queryPending(key, data, error),
    error,
    refetch,
  };
}
