import { rowsToCsv } from "@hvelv/shared/lib/linkCsvSerialize";
import {
  emptyBulkLinkCsvRow,
  type BulkLinkCsvColumn,
  type BulkLinkCsvRow,
} from "@hvelv/shared/lib/parseLinkCsv";

import {
  csvColumnsForResource,
  getLinkCreateContext,
  getTemplateSuffix,
  type LinkCreateContext,
} from "@/features/links/shared/core/linkCreateContext.ts";
import { saveBlobToDisk } from "@/lib/utils/file/downloadFile";
import { safeSlugPart } from "@/lib/utils/text/slug";

/** A template must re-import cleanly: a hardcoded date is in the past soon. */
const sampleExpiresAt = (): string =>
  new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

function sampleRow(overrides: Partial<BulkLinkCsvRow>): BulkLinkCsvRow {
  return { ...emptyBulkLinkCsvRow(), ...overrides };
}

function buildExampleRows(ctx: LinkCreateContext): BulkLinkCsvRow[] {
  if (ctx.isFileRequest) {
    return [
      sampleRow({
        name: "Q1 tax documents - Acme",
        allow_list: "client@acme.com",
        email_protection: "true",
        view_notifications: "true",
      }),
      sampleRow({
        name: "Vendor onboarding uploads",
        allow_list: "vendor@partner.io",
        password: "choose-a-strong-password",
        email_protection: "true",
        email_authentication: "true",
        allow_folder_uploads: "true",
        manage_replace: "true",
        manage_delete: "true",
      }),
      sampleRow({
        name: "Version-only collect (auth required)",
        allow_list: "uploader@example.com",
        email_protection: "true",
        email_authentication: "true",
        manage_version: "true",
      }),
      sampleRow({
        name: "Open collect link",
        allow_list: "uploader@example.com",
      }),
    ];
  }

  if (ctx.isDataroom) {
    return [
      sampleRow({
        name: "Investor update - March",
        allow_list: "investor@acme.com",
        email_protection: "true",
        view_notifications: "true",
      }),
      sampleRow({
        name: "Partner review (password)",
        allow_list: "partner@beta.io",
        password: "choose-a-strong-password",
        email_protection: "true",
        email_authentication: "true",
      }),
      sampleRow({
        name: "Teaser link with expiry",
        deny_list: "competitor@rival.com",
        expires_at: sampleExpiresAt(),
        custom_slug: "march-teaser",
      }),
    ];
  }

  if (ctx.isVideo) {
    return [
      sampleRow({
        name: "Product demo - Acme",
        allow_list: "prospect@acme.com",
        email_protection: "true",
      }),
      sampleRow({
        name: "Restricted playback",
        allow_list: "client@acme.com",
        expires_at: sampleExpiresAt(),
        email_protection: "true",
        view_notifications: "true",
        pause_when_muted: "true",
        disable_playback_speed: "true",
        disable_fast_forward: "true",
      }),
    ];
  }

  if (ctx.isMedia) {
    return [
      sampleRow({
        name: "Podcast episode share",
        allow_list: "listener@acme.com",
        email_protection: "true",
      }),
      sampleRow({
        name: "Audio with playback limits",
        allow_list: "subscriber@acme.com",
        password: "choose-a-strong-password",
        pause_when_muted: "true",
        disable_playback_speed: "false",
        disable_fast_forward: "true",
      }),
    ];
  }

  if (ctx.isNotion) {
    return [
      sampleRow({
        name: "Notion page - team share",
        allow_list: "teammate@acme.com",
        email_protection: "true",
      }),
      sampleRow({
        name: "External reviewer",
        allow_list: "reviewer@partner.io",
        expires_at: sampleExpiresAt(),
        email_authentication: "true",
        custom_slug: "notion-review",
      }),
    ];
  }

  if (ctx.isLink) {
    return [
      sampleRow({
        name: "Product tour - team share",
        allow_list: "teammate@acme.com",
        email_protection: "true",
      }),
      sampleRow({
        name: "External reviewer",
        allow_list: "reviewer@partner.io",
        expires_at: sampleExpiresAt(),
        email_authentication: "true",
        custom_slug: "product-tour",
      }),
    ];
  }

  if (ctx.documentDownloadOnly) {
    return [
      sampleRow({
        name: "Download package - Q4",
        allow_list: "user@acme.com",
        email_protection: "true",
      }),
      sampleRow({
        name: "Secure download link",
        allow_list: "client@acme.com",
        password: "choose-a-strong-password",
        expires_at: sampleExpiresAt(),
        email_authentication: "true",
      }),
    ];
  }

  return [
    sampleRow({
      name: "Series A deck - Jane",
      allow_list: "jane@investor.com",
      email_protection: "true",
    }),
    sampleRow({
      name: "Beta Corp - secure link",
      allow_list: "ceo@beta.io",
      deny_list: "competitor@rival.com",
      expires_at: sampleExpiresAt(),
      password: "choose-a-strong-password",
      allow_download: "false",
      email_protection: "true",
      email_authentication: "true",
      view_notifications: "true",
      custom_slug: "beta-corp-2026",
    }),
    sampleRow({
      name: "Open link (minimal row)",
      allow_list: "viewer@example.com",
    }),
  ];
}

export function linkTemplateCsv(options: {
  isDataroom: boolean;
  documentType?: string | null | undefined;
  documentDownloadOnly?: boolean | undefined;
  fileRequestMode?: boolean | undefined;
}): string {
  const ctx = getLinkCreateContext(options);
  const columns: BulkLinkCsvColumn[] = csvColumnsForResource(options);
  return rowsToCsv(buildExampleRows(ctx), columns);
}

export function downloadCsvFile(content: string, filename: string) {
  // BOM: Excel otherwise re-encodes non-ASCII names as ANSI on save, which
  // breaks the next re-import.
  saveBlobToDisk(
    new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8;" }),
    filename,
  );
}

function slugifyFilenamePart(value: string, fallback: string): string {
  return safeSlugPart(value.trim().toLowerCase(), {
    maxLength: 60,
    fallback,
  });
}

export function buildTemplateFilename(
  resourceName: string,
  options?: {
    documentType?: string | null | undefined;
    documentDownloadOnly?: boolean | undefined;
    isDataroom?: boolean | undefined;
    fileRequestMode?: boolean | undefined;
  },
): string {
  const ctx = getLinkCreateContext(options ?? {});
  const resourceSlug = slugifyFilenamePart(resourceName, "resource");
  const suffix = getTemplateSuffix(ctx);
  return `${resourceSlug}-bulk-create-links-${suffix}.csv`;
}
