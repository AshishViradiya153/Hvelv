import type { Organization } from "@/features/auth";
import {
  orgMetadataFromForm,
  type OrgValues,
} from "@/lib/schemas/organizationSchema";
import { generateSlug } from "@/lib/utils/text/slug";

export type OrgInput = {
  name: string;
  slug: string;
  metadata?: Record<string, unknown> | undefined;
};

export function createOrgFromForm(
  create: (input: OrgInput) => Promise<Organization | null>,
  values: OrgValues,
): Promise<Organization | null> {
  return create({
    name: values.workspaceName.trim(),
    slug: generateSlug(values.workspaceSlug),
    metadata: orgMetadataFromForm(values),
  });
}
