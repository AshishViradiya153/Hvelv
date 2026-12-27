import "server-only";

import type { ViewAgreementAcceptance } from "@/lib/db/viewAgreementAcceptance";
import { isVerifiedVisit } from "@/lib/db/viewScope";

type FlagsView = {
  verified?: boolean | null | undefined;
  Viewer?:
    | {
        verified?: boolean | null | undefined;
        isInternal?: boolean | null | undefined;
      }
    | null
    | undefined;
};

/** One source for the viewer-facing flags every visit/audit row exposes. */
export function viewFlags(
  view: FlagsView,
  agreementAcceptance?:
    Pick<ViewAgreementAcceptance, "isAgreementAccepted"> | null | undefined,
): {
  isEmailVerified: boolean;
  isInternal: boolean;
  isAgreementAccepted: boolean;
} {
  return {
    isEmailVerified: isVerifiedVisit(view),
    isInternal: Boolean(view.Viewer?.isInternal),
    isAgreementAccepted: agreementAcceptance?.isAgreementAccepted ?? false,
  };
}
