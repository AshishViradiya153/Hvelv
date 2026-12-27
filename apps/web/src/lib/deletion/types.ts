export type DeleteTarget = "account" | "organization";

type GateCode = "owns_organizations" | "not_owner" | "organization_not_found";

export interface DeleteGate {
  code: GateCode;
  message: string;
  links?: Array<{ label: string; href: string }> | undefined;
}

export interface AccountCheck {
  target: "account";
  canDelete: boolean;
  gates: DeleteGate[];
}

export interface OrgCheck {
  target: "organization";
  canDelete: boolean;
  gates: DeleteGate[];
  orgName?: string | undefined;
}

export type DeleteCheck = AccountCheck | OrgCheck;

export type DeleteCheckInput =
  { target: "account" } | { target: "organization"; organizationId: string };

/** Payload shared so community trigger sites avoid importing the Enterprise task module. */
export type OrganizationTaskPayload = {
  organizationId: string;
  requestedByUserId: string;
};
