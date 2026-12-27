import { z } from "zod";

import { folderNameFieldSchema } from "@hvelv/shared/api/schemas/v1-writes";

export const folderNameSchema = folderNameFieldSchema;

export const renameFolderSchema = z.object({
  name: folderNameSchema,
});
