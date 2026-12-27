import { z } from "zod";

import {
  folderTreeChildrenSchema,
  folderTreeNodeListSchema,
  folderTreeNodeSchema,
  folderTreeRootSchema,
  nodeBreadcrumbsPayloadSchema,
  treeFolderRowSchema,
} from "@hvelv/shared/api/schemas/folders";

/** Folder-tree response parsers shared by the tree clients/hooks. The item
 *  contracts live in @hvelv/shared/api/schemas/folders; these wrappers keep
 *  the cache-tolerant date union and unwrap `{ data }` where the v1 API adds it. */

export { folderTreeNodeSchema };

export const treeFolderSchema = treeFolderRowSchema;

export const treeRootSchema = folderTreeRootSchema.extend({
  folders: z.array(treeFolderRowSchema),
});

/** v1 org/personal wrap in `{ data }`; room handlers stay flat. Unwrap when present. */
function envelopeAware<T extends z.ZodType>(schema: T) {
  return z.preprocess(
    (value) =>
      typeof value === "object" && value !== null && "data" in value
        ? value.data
        : value,
    schema,
  );
}

export const treeRootResponseSchema = envelopeAware(treeRootSchema);

export const folderTreeNodesResponseSchema = envelopeAware(
  folderTreeNodeListSchema,
);

export const treeChildrenResponseSchema = envelopeAware(
  folderTreeChildrenSchema.extend({
    folders: z.array(treeFolderRowSchema).optional(),
  }),
);

export const breadcrumbResponseSchema = envelopeAware(
  nodeBreadcrumbsPayloadSchema,
);
