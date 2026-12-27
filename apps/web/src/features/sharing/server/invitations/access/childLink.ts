import "server-only";

import {
  inArray,
  type CustomFieldType,
  type Link,
  type TxClient,
} from "@hvelv/db";
import { Link as LinkTable } from "@hvelv/db/schema";

import { duplicateLinkCore, revalidateLinks } from "@/features/links/server";

export async function deactivateChildLinks(
  tx: TxClient,
  childLinkIds: Iterable<string | null | undefined>,
): Promise<void> {
  const uniqueIds = [
    ...new Set([...childLinkIds].filter((id): id is string => Boolean(id))),
  ];
  if (uniqueIds.length === 0) return;

  await tx
    .update(LinkTable)
    .set({ isActive: false, updatedAt: new Date() })
    .where(inArray(LinkTable.id, uniqueIds));
  await revalidateLinks(tx, uniqueIds);
}

export type ParentLinkWithRelations = Link & {
  tags?: { tagId: string }[] | undefined;
  customFields?:
    | Array<{
        type: CustomFieldType;
        identifier: string;
        label: string;
        placeholder: string | null;
        required: boolean;
        options: string[];
      }>
    | undefined;
  domain?: { slug: string | null } | null | undefined;
};

export function mapParentLinkForClone(
  row: Record<string, unknown> & {
    LinkTags?: { tagId: string }[] | undefined;
    CustomFields?:
      | Array<{
          type: CustomFieldType;
          identifier: string;
          label: string;
          placeholder: string | null;
          required: boolean;
          options: string[] | null;
        }>
      | undefined;
    Domain?: { slug: string | null } | null | undefined;
  },
): ParentLinkWithRelations {
  return {
    ...(row as Link),
    tags: row.LinkTags,
    customFields: row.CustomFields?.map((field) => ({
      ...field,
      options: field.options ?? [],
    })),
    domain: row.Domain,
  };
}

export async function createChildLink(
  tx: TxClient,
  parentLink: ParentLinkWithRelations,
  organizationId: string,
  recipientEmail: string,
  actor?: {
    userId: string;
    scope: "ALL" | "SHARED";
  } | null,
): Promise<{ id: string }> {
  const parentName = parentLink.name?.trim() || "Link";
  // Actor-threaded when the inviter resolves (agreement attachment re-
  // checks their document access); null stays the documented system path
  // for unresolved inviters, whose campaigns are already loadLink-gated.
  const child = await duplicateLinkCore(
    tx,
    parentLink,
    organizationId,
    actor ?? null,
    {
      name: `${parentName} - ${recipientEmail}`,
      linkType:
        parentLink.linkType === "DOCUMENT_LINK" ||
        parentLink.linkType === "DOCUMENT_PERSONAL_LINK"
          ? "DOCUMENT_PERSONAL_LINK"
          : parentLink.linkType,
      parentLinkId: parentLink.id,
      allowList: [recipientEmail],
      // The child must not inherit a deny entry for its own recipient
      // (revoke-then-reinvite would bounce off the gate's deny check).
      denyList: (parentLink.denyList ?? []).filter(
        (entry) =>
          entry.trim().toLowerCase() !== recipientEmail.trim().toLowerCase(),
      ),
      key: null,
    },
  );
  return { id: child.id };
}
