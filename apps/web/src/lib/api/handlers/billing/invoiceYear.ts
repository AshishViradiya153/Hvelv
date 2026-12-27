import { ApiError } from "@/lib/api/errors";

/** Absent year means "current"; a present typo must not silently read the wrong year. */
export function parseInvoiceYear(
  raw: string | null,
  now: Date = new Date(),
): number {
  const trimmed = raw?.trim() ?? "";
  if (trimmed === "") return now.getUTCFullYear();
  // Digits only: Number("2e3") and Number("0x7E8") silently resolve to years.
  const year = /^\d{4}$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new ApiError({
      code: "bad_request",
      message: "year must be an integer between 2000 and 2100",
    });
  }
  return year;
}
