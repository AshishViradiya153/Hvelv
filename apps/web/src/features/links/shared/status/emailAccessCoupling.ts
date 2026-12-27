import { parseCsvBool } from "@hvelv/shared/lib/csvBool";
import type {
  BulkLinkCsvColumn,
  BulkLinkCsvRow,
} from "@hvelv/shared/lib/parseLinkCsv";

import type { LinkPresetDetails } from "@/features/content/server";
import { permissionsFromFlags, type ManagePerm } from "@/features/sharing";

interface EmailAccessFlags {
  emailProtected: boolean;
  emailAuthenticated: boolean;
  enableNotification: boolean;
}

interface EmailAccessExplicit {
  emailProtected?: boolean | undefined;
  emailAuthenticated?: boolean | undefined;
  enableNotification?: boolean | undefined;
}

const EMAIL_ACCESS_OFF: EmailAccessFlags = {
  emailProtected: false,
  emailAuthenticated: false,
  enableNotification: false,
};

export function coupleEmailAccess(
  base: EmailAccessFlags,
  explicit: EmailAccessExplicit,
): EmailAccessFlags {
  const authOn = explicit.emailAuthenticated === true;
  const notifOn = explicit.enableNotification === true;
  const finalProtected =
    authOn || notifOn ? true : (explicit.emailProtected ?? base.emailProtected);
  if (!finalProtected) return EMAIL_ACCESS_OFF;
  return {
    emailProtected: true,
    emailAuthenticated: explicit.emailAuthenticated ?? base.emailAuthenticated,
    enableNotification: explicit.enableNotification ?? base.enableNotification,
  };
}

export function resolveEmailAccess(
  row: EmailAccessExplicit,
  preset: Pick<
    LinkPresetDetails,
    "emailProtected" | "emailAuthenticated" | "enableNotification"
  >,
): EmailAccessFlags {
  const base: EmailAccessFlags = {
    emailProtected: row.emailProtected ?? preset.emailProtected ?? true,
    emailAuthenticated:
      row.emailAuthenticated ?? preset.emailAuthenticated ?? false,
    enableNotification:
      row.enableNotification ?? preset.enableNotification ?? false,
  };

  return coupleEmailAccess(base, {
    emailProtected: row.emailProtected,
    emailAuthenticated: row.emailAuthenticated,
    enableNotification: row.enableNotification,
  });
}

export function managePermsFromCells(cells: BulkLinkCsvRow): ManagePerm[] {
  return permissionsFromFlags({
    replace: parseCsvBool(cells.manage_replace) === true,
    version: parseCsvBool(cells.manage_version) === true,
    delete: parseCsvBool(cells.manage_delete) === true,
  });
}

export function syncManageCells(
  cells: BulkLinkCsvRow,
  changedColumn?: BulkLinkCsvColumn,
): BulkLinkCsvRow {
  const next: BulkLinkCsvRow = { ...cells };
  const replaceOn = parseCsvBool(next.manage_replace) === true;
  const versionOn = parseCsvBool(next.manage_version) === true;

  if (changedColumn === "manage_replace" && replaceOn) {
    next.manage_version = "false";
  } else if (changedColumn === "manage_version" && versionOn) {
    next.manage_replace = "false";
  } else if (replaceOn && versionOn) {
    next.manage_version = "false";
  }

  return next;
}

export type EmailAccessCellOptions = {
  fileRequestMode?: boolean | undefined;
  lockUploaderEmail?: boolean | undefined;
};

export function syncEmailAccessCells(
  cells: BulkLinkCsvRow,
  changedColumn?: BulkLinkCsvColumn,
  options?: EmailAccessCellOptions,
): BulkLinkCsvRow {
  const next: BulkLinkCsvRow = { ...cells };

  if (options?.lockUploaderEmail || options?.fileRequestMode) {
    next.email_protection = "true";
    next.email_authentication = "true";
    return next;
  }

  if (
    changedColumn === "email_protection" &&
    parseCsvBool(next.email_protection) === false
  ) {
    next.email_authentication = "";
    next.view_notifications = "";
    return next;
  }

  const authOn = parseCsvBool(next.email_authentication) === true;
  const notifOn = parseCsvBool(next.view_notifications) === true;

  if (authOn || notifOn) {
    next.email_protection = "true";
    return next;
  }

  if (parseCsvBool(next.email_protection) === false) {
    next.email_authentication = "";
    next.view_notifications = "";
  }

  return next;
}
