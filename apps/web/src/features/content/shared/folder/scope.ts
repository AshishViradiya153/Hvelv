import type { ContentFilter } from "@/lib/constants";

type OrgContentScope = {
  kind: "org";
  organizationId: string;
  organizationSlug: string;
  activeFilter: ContentFilter;
};

export type DataroomScope = {
  kind: "dataroom";
  organizationId: string;
  organizationSlug: string;
  dataroomId: string;
};

export type PersonalScope = {
  kind: "personal";
  organizationId: string;
  organizationSlug: string;
  activeFilter: ContentFilter;
};

export type ContentScope = OrgContentScope | DataroomScope | PersonalScope;

export function isDataroomScope(scope: ContentScope): scope is DataroomScope {
  return scope.kind === "dataroom";
}

export function isPersonalScope(scope: ContentScope): scope is PersonalScope {
  return scope.kind === "personal";
}

export function resolveContentScope(input: {
  organizationId: string;
  organizationSlug: string;
  isDataroom: boolean;
  dataroomId?: string | undefined;
  space?: "library" | "personal" | undefined;
  activeFilter?: ContentFilter | undefined;
}): ContentScope {
  if (input.isDataroom && input.dataroomId) {
    return {
      kind: "dataroom",
      organizationId: input.organizationId,
      organizationSlug: input.organizationSlug,
      dataroomId: input.dataroomId,
    };
  }

  if (input.space === "personal") {
    return {
      kind: "personal",
      organizationId: input.organizationId,
      organizationSlug: input.organizationSlug,
      activeFilter: input.activeFilter ?? "organization",
    };
  }

  return {
    kind: "org",
    organizationId: input.organizationId,
    organizationSlug: input.organizationSlug,
    activeFilter: input.activeFilter ?? "organization",
  };
}
