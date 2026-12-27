import { msg } from "@lingui/core/macro";

import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import { toRequestError } from "@/lib/api/clientErrors";
import { orgFetch } from "@/lib/fetcher";

export async function checkSlugAvailability(
  slug: string,
  domainSlug: string,
  linkId: string | undefined,
  translate: MsgTr,
): Promise<{ available: boolean; error: string | null }> {
  const fallbackMessage = translate(msg`Failed to check slug availability`);
  try {
    const params = new URLSearchParams({
      linkSlug: slug,
      domainSlug,
    });
    if (linkId) {
      params.set("linkId", linkId);
    }
    const response = await orgFetch(
      `/api/v1/links/check-slug?${params.toString()}`,
    );

    if (!response.ok) {
      const err = await toRequestError(response, fallbackMessage);
      return { available: false, error: err.message };
    }

    const raw: unknown = await response.json();
    const data =
      typeof raw === "object" && raw !== null && "data" in raw ? raw.data : raw;
    const record = typeof data === "object" && data !== null ? data : undefined;
    const available =
      record !== undefined &&
      "available" in record &&
      record.available === true;
    const errorText =
      record !== undefined &&
      "error" in record &&
      typeof record.error === "string"
        ? record.error
        : null;
    return {
      available,
      error: errorText || null,
    };
  } catch {
    return {
      available: false,
      error: fallbackMessage,
    };
  }
}
