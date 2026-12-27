import { accessListConflicts } from "@hvelv/shared/lib/accessList";

/** Custom-field types whose options are user choices, not free text. */
const SELECT_FIELD_TYPES = new Set(["SELECT", "MULTI_SELECT"]);

interface LinkRuleCustomField {
  type: string;
  identifier: string;
  options?: string[] | undefined;
}

/** Schema-independent structural values so server schemas and both forms share one implementation. */
export interface LinkRuleValues {
  emailProtected?: boolean | null | undefined;
  enablePassword?: boolean | null | undefined;
  password?: string | null | undefined;
  enableAgreement?: boolean | null | undefined;
  agreementId?: string | null | undefined;
  enableWatermark?: boolean | null | undefined;
  watermarkConfigId?: string | null | undefined;
  watermarkText?: string | null | undefined;
  watermarkImage?: unknown;
  enableAllowList?: boolean | null | undefined;
  allowList?: string | null | undefined;
  enableDenyList?: boolean | null | undefined;
  denyList?: string | null | undefined;
  enableCustomFields?: boolean | null | undefined;
  customFields?: LinkRuleCustomField[] | null | undefined;
}

type LinkRuleIssueCode =
  | "custom_fields_required"
  | "duplicateIdentifier"
  | "custom_field_options_required"
  | "optionsNotAllowed"
  | "password_required"
  | "agreement_required"
  | "agreement_requires_email"
  | "watermark_required"
  | "access_list_conflict";

interface BaseIssue {
  path: Array<string | number>;
}

interface ConflictIssue extends BaseIssue {
  code: "access_list_conflict";
  conflicts: string[];
}

interface PlainIssue extends BaseIssue {
  code: Exclude<LinkRuleIssueCode, "access_list_conflict">;
}

export type LinkRuleIssue = ConflictIssue | PlainIssue;

/** Dependent fields filled, options match type, allow/deny disjoint; blank password reuses the stored one. */
export function linkRuleIssues(
  values: LinkRuleValues,
  options: { keepExistingPassword?: boolean | undefined } = {},
): LinkRuleIssue[] {
  const issues: LinkRuleIssue[] = [];

  if (values.enableCustomFields) {
    const fields = values.customFields ?? [];
    if (fields.length === 0) {
      issues.push({ code: "custom_fields_required", path: ["customFields"] });
    } else {
      const seenIdentifiers = new Set<string>();
      fields.forEach((field, index) => {
        const identifier = field.identifier.trim().toLowerCase();
        if (identifier) {
          if (seenIdentifiers.has(identifier)) {
            issues.push({
              code: "duplicateIdentifier",
              path: ["customFields", index, "identifier"],
            });
          } else {
            seenIdentifiers.add(identifier);
          }
        }

        const hasOptions = (field.options ?? []).some(
          (option) => option.trim() !== "",
        );
        if (SELECT_FIELD_TYPES.has(field.type)) {
          if (!hasOptions) {
            issues.push({
              code: "custom_field_options_required",
              path: ["customFields", index, "options"],
            });
          }
        } else if (hasOptions) {
          issues.push({
            code: "optionsNotAllowed",
            path: ["customFields", index, "options"],
          });
        }
      });
    }
  }

  if (
    values.enablePassword &&
    !values.password?.trim() &&
    !options.keepExistingPassword
  ) {
    issues.push({ code: "password_required", path: ["password"] });
  }

  if (values.enableAgreement && !values.agreementId?.trim()) {
    issues.push({ code: "agreement_required", path: ["agreementId"] });
  }

  if (values.enableAgreement && values.emailProtected === false) {
    issues.push({
      code: "agreement_requires_email",
      path: ["emailProtected"],
    });
  }

  if (
    values.enableWatermark &&
    !values.watermarkConfigId &&
    !values.watermarkText?.trim() &&
    !values.watermarkImage
  ) {
    issues.push({ code: "watermark_required", path: ["watermarkText"] });
  }

  if (values.enableAllowList && values.enableDenyList) {
    const conflicts = accessListConflicts(
      values.allowList ?? undefined,
      values.denyList ?? undefined,
    );
    if (conflicts.length > 0) {
      // Both inputs are wrong, so both should be highlighted.
      issues.push({
        code: "access_list_conflict",
        path: ["allowList"],
        conflicts,
      });
      issues.push({
        code: "access_list_conflict",
        path: ["denyList"],
        conflicts,
      });
    }
  }

  return issues;
}

export type LinkRuleMessages = {
  [Code in Exclude<LinkRuleIssueCode, "access_list_conflict">]: string;
} & {
  accessListConflict: (conflicts: string[]) => string;
};

export function linkRuleMessage(
  issue: LinkRuleIssue,
  messages: LinkRuleMessages,
): string {
  return issue.code === "access_list_conflict"
    ? messages.accessListConflict(issue.conflicts)
    : messages[issue.code];
}
