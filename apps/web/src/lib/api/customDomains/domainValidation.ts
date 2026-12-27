import "server-only";

import { z } from "zod";

import { db, type DbOrTx } from "@hvelv/db";
import { normalizeDomain } from "@hvelv/shared/lib/domain";
import { isValidDomain } from "@hvelv/shared/lib/registrableDomain";

import { ApiError } from "@/lib/api/errors";

export const validateDomain = async (
  domain: string,
  excludeDomainId?: string | undefined,
): Promise<{ error: string | null; code?: ApiError["code"] | undefined }> => {
  if (!domain || typeof domain !== "string") {
    return { error: "Missing domain", code: "unprocessable_entity" };
  }
  if (!isValidDomain(domain)) {
    return { error: "Invalid domain", code: "unprocessable_entity" };
  }
  // Canonical form is www-stripped: storage and resolution must agree.
  const cleaned = normalizeDomain(domain);
  const exists = await verifiedDomainClaimExists(cleaned, db, excludeDomainId);
  if (exists) {
    return { error: "Domain is already in use.", code: "conflict" };
  }
  return { error: null };
};

/** Only verified, unarchived rows claim the canonical slug. */
export const verifiedDomainClaimExists = async (
  domain: string,
  dbOrTx: DbOrTx = db,
  excludeDomainId?: string | undefined,
): Promise<boolean> => {
  const canonical = normalizeDomain(domain);
  const row = await dbOrTx.query.Domain.findFirst({
    columns: { id: true },
    where: {
      slug: canonical,
      verified: true,
      archived: false,
      ...(excludeDomainId ? { id: { ne: excludeDomainId } } : {}),
    },
  });
  return Boolean(row);
};

/** Claim check for grant paths (serialized per canonical slug). */
export const verifiedClaimHeldByOther = async (
  domain: string,
  excludeDomainId: string,
  dbOrTx: DbOrTx = db,
): Promise<boolean> => {
  const canonical = normalizeDomain(domain);
  const row = await dbOrTx.query.Domain.findFirst({
    columns: { id: true },
    where: {
      slug: canonical,
      verified: true,
      archived: false,
      id: { ne: excludeDomainId },
    },
  });
  return Boolean(row);
};

export const vercelDomainOutcomeSchema = z
  .object({
    error: z
      .object({
        code: z.string(),
        projectId: z.string().optional(),
        message: z.string(),
      })
      .optional(),
    verified: z.boolean().optional(),
  })
  .loose();

export type VercelDomainOutcome = z.infer<typeof vercelDomainOutcomeSchema>;

/** Non-OK Vercel responses still carry a structured JSON `error` payload that callers inspect. */
export async function parseVercelJson<TSchema extends z.ZodType>(
  res: Response,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  const body: unknown = await res.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError({
      code: "service_unavailable",
      message: "Unexpected response from Vercel",
    });
  }
  return parsed.data;
}
