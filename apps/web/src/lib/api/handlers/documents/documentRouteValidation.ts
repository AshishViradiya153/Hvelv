import "server-only";

import { cache } from "react";

import { db } from "@hvelv/db";

import { ApiError } from "@/lib/api/errors";
import { documentInOrg } from "@/lib/db/tenancy";

export const validateDocumentVersions = cache(
  async (
    documentId: string,
    organizationId: string,
    versionsToValidate: number[],
  ): Promise<void> => {
    if (versionsToValidate.length === 0) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid version number",
      });
    }

    const uniqueToValidate = [...new Set(versionsToValidate)];
    const versions = await db.query.DocumentVersion.findMany({
      columns: { id: true },
      where: {
        documentId,
        versionNumber: { in: uniqueToValidate },
        RAW: () => documentInOrg(documentId, organizationId),
      },
    });

    if (versions.length !== uniqueToValidate.length) {
      throw new ApiError({
        code: "not_found",
        message: "One or more versions not found",
      });
    }
  },
);
