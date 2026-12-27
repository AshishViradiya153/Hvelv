import { parsePageId } from "notion-utils";

import { notion } from "./notionClient";

function notionPageIdFromUrl(url: string): string | null {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname;

    const parsed = parsePageId(url) || parsePageId(pathname);
    if (parsed) return parsed;

    const pageIdMatch = pathname.match(
      /\b(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\b/i,
    );
    if (pageIdMatch) return parsePageId(pageIdMatch[0]) ?? pageIdMatch[0];

    return null;
  } catch {
    return null;
  }
}

/** Resolves a notion.site slug via Notion's internal public-page API (react-notion-x approach). */
async function getNotionPageIdFromSlug(url: string): Promise<string | null> {
  const urlObj = new URL(url);
  const hostname = urlObj.hostname;

  const domainMatch = hostname.match(/^([^.]+)\.notion\.site$/);
  if (!domainMatch) {
    throw new Error(`Invalid Notion site URL format: ${url}`);
  }

  const spaceDomain = domainMatch[1];

  // An empty slug resolves the space's page instead.
  const slug = urlObj.pathname.substring(1) || "";

  const apiUrl = `https://${spaceDomain}.notion.site/api/v3/getPublicPageDataForDomain`;
  const payload = {
    type: "block-space",
    name: "page",
    slug,
    spaceDomain,
    requestedOnPublicDomain: true,
  };

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (compatible; MyApp/1.0)",
    },
    body: JSON.stringify(payload),
    // Bounded: an unresponsive upstream must not hold the viewer request.
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(
      `Notion API request failed: ${response.status} ${response.statusText}`,
    );
  }

  const data: unknown = await response.json();

  if (
    typeof data === "object" &&
    data !== null &&
    "pageId" in data &&
    typeof data.pageId === "string" &&
    data.pageId
  ) {
    return data.pageId;
  }
  throw new Error("No pageId found in Notion API response");
}

export async function validateNotionUrl(url: string): Promise<{
  success: boolean;
  pageId?: string | undefined;
  error?: string | undefined;
}> {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;

    const isNotionSo = hostname === "www.notion.so" || hostname === "notion.so";
    const isNotionSite = hostname.endsWith(".notion.site");

    let pageId: string | null = null;

    pageId = parsePageId(url, { uuid: false }) ?? null;

    if (isNotionSo) {
      if (!pageId) {
        pageId = parsePageId(url) ?? parsePageId(urlObj.pathname) ?? null;
      }
      if (!pageId) {
        return {
          success: false,
          error: `Unable to extract page ID from Notion URL: ${url}`,
        };
      }
    } else if (!isNotionSite) {
      if (!pageId) {
        pageId = notionPageIdFromUrl(url);
      }
      if (!pageId) {
        return {
          success: false,
          error: `Unable to extract page ID from custom domain URL: ${url}`,
        };
      }
    } else {
      if (!pageId) {
        try {
          pageId = await getNotionPageIdFromSlug(url);
        } catch (error) {
          return {
            success: false,
            error:
              error instanceof Error
                ? error.message
                : `Unable to resolve Notion page from slug: ${url}`,
          };
        }
      }
    }

    if (!pageId) {
      return {
        success: false,
        error: "Notion page not found",
      };
    }

    await notion.getPage(pageId);

    return { success: true, pageId };
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "This Notion page isn't publicly available",
    };
  }
}
