import { msg } from "@lingui/core/macro";

import { accessListConflictSummary } from "@hvelv/shared/lib/accessList";
import type { MsgTr } from "@hvelv/shared/lib/i18n/msgTr";

import type { LinkRuleMessages } from "@/features/links/shared/utils/linkRuleIssues.ts";

const customFieldsRequired = msg`At least one custom field is required when custom fields are enabled`;
const identifierMustBeUnique = msg`Identifiers must be unique`;
const selectOptionsRequired = msg`At least one option is required for select fields`;
const optionsOnlyForSelect = msg`Options are only supported for select fields`;
const passwordRequired = msg`Password is required when password protection is enabled`;
const agreementRequired = msg`Please select an agreement`;
const agreementRequiresEmail = msg`Agreement requires email protection so viewers can be identified`;
const watermarkRequired = msg`Please select a watermark config, enter watermark text, or upload an image`;
const conflictMore = msg` and {count} more`;
const conflictMessage = msg`The same email or domain cannot be in both allow and block lists: {conflictList}{suffix}`;

/** The client-side text for the shared link rules, in one place. */
export function linkRuleMessages(translate: MsgTr): LinkRuleMessages {
  return {
    custom_fields_required: translate(customFieldsRequired),
    duplicateIdentifier: translate(identifierMustBeUnique),
    custom_field_options_required: translate(selectOptionsRequired),
    optionsNotAllowed: translate(optionsOnlyForSelect),
    password_required: translate(passwordRequired),
    agreement_required: translate(agreementRequired),
    agreement_requires_email: translate(agreementRequiresEmail),
    watermark_required: translate(watermarkRequired),
    accessListConflict: (conflicts) => {
      const { list, hidden } = accessListConflictSummary(conflicts);
      const suffix =
        hidden > 0 ? translate(conflictMore, { count: hidden }) : "";
      return translate(conflictMessage, { conflictList: list, suffix });
    },
  };
}
