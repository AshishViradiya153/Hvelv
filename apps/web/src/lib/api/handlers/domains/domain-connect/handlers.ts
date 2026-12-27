import "server-only";

import { NextRequest } from "next/server";

import { PUBLIC_APP_URL } from "@hvelv/shared/lib/brand";
import { getSubdomain } from "@hvelv/shared/lib/domain";
import { getApexDomain } from "@hvelv/shared/lib/registrableDomain";

import { assertFeatureAllowed } from "@/features/billing/server/assertPlanLimit";
import {
  createOrganizationDomain,
  type VercelDomainJson,
} from "@/lib/api/customDomains/createOrganizationDomain";
import {
  buildSignedApplyUrl,
  createDomainConnectState,
  discoverVercelDomainConnect,
  isDomainConnectConfigured,
  isDomainConnectOnboarded,
  parseDomainConnectState,
} from "@/lib/api/customDomains/domainConnect";
import { consumeNonce } from "@/lib/api/customDomains/domainConnectNonce";
import { validateDomain } from "@/lib/api/customDomains/domainValidation";
import { ApiError } from "@/lib/api/errors";
import {
  assertDomainManagePermission,
  type DomainActorArgs,
} from "@/lib/api/handlers/domains/handlers";
import { readJsonBody } from "@/lib/api/utils";
import { emitAudit } from "@/lib/audit/emitAudit";
import { createDomainSchema } from "@/lib/validation/domainValidations";

function verificationVariables(
  domainSlug: string,
  domainJson: VercelDomainJson | null,
): { groupIds: string[]; variables: Record<string, string> } {
  const apex = getApexDomain(domainSlug);
  const host = getSubdomain(domainSlug, apex);
  const groupIds = host ? ["subdomain"] : ["apex"];

  const txt = domainJson?.verification?.find((x) => x.type === "TXT");
  if (!txt?.value) {
    return { groupIds, variables: {} };
  }

  groupIds.push("verify");
  return {
    groupIds,
    variables: {
      verificationToken: txt.value,
    },
  };
}

export async function startDomainConnectCore(
  request: NextRequest,
  args: DomainActorArgs,
) {
  assertDomainManagePermission(args);
  if (!isDomainConnectConfigured()) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Connect with Vercel is not configured yet. Use Add Domain and configure DNS manually.",
    });
  }

  const body = await readJsonBody(request);
  const data = createDomainSchema.parse(body);

  // Plan entitlement first: custom domains are a paid tier; do not probe
  // Vercel's API or DNS for organizations that are not entitled.
  await assertFeatureAllowed(
    args.organizationId,
    "docLinkDomain",
    "Custom link domains require the Pro plan. Upgrade to use them.",
  );
  const validation = await validateDomain(data.slug);
  if (validation.error) {
    throw new ApiError({
      code: validation.code || "unprocessable_entity",
      message: validation.error,
    });
  }

  const [settings, templateOnboarded] = await Promise.all([
    discoverVercelDomainConnect(data.slug),
    isDomainConnectOnboarded(),
  ]);

  if (!settings?.urlSyncUX) {
    throw new ApiError({
      code: "bad_request",
      message:
        "This domain is not using Vercel DNS. Use Add Domain and configure DNS manually, or point nameservers to Vercel first.",
    });
  }

  if (!templateOnboarded) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Vercel Domain Connect is not ready for this workspace yet (template pending onboarding). Use Add Domain and configure DNS manually.",
    });
  }

  const {
    cleaned,
    domain: createdDomain,
    vercelDomainJson,
  } = await createOrganizationDomain({
    organizationId: args.organizationId,
    slug: data.slug,
    expiredUrl: data.expiredUrl,
    notFoundUrl: data.notFoundUrl,
    includeVercelDomainJson: true,
  });

  await emitAudit(
    {
      organizationId: args.organizationId,
      action: "DOMAIN_CREATED",
      actor: args.auditActor,
      targets: [
        {
          type: "domain",
          id: createdDomain.id,
          metadata: { name: createdDomain.slug },
        },
      ],
    },
    "domain-created",
  );

  const apex = getApexDomain(cleaned);
  const host = getSubdomain(cleaned, apex);
  const orgSlug = args.organizationSlug;
  const { groupIds, variables } = verificationVariables(
    cleaned,
    vercelDomainJson,
  );

  const applyUrl = buildSignedApplyUrl({
    urlSyncUX: settings.urlSyncUX,
    domain: apex,
    host,
    redirectUri: `${PUBLIC_APP_URL}/organization/${orgSlug}/settings/domain?domain_connect=1`,
    state: createDomainConnectState({
      domainSlug: cleaned,
      organizationSlug: orgSlug,
    }),
    groupId: groupIds.join(","),
    variables,
  });

  return { applyUrl };
}

/** `state` is HMAC-signed and must decode to this org's slug. */
export async function resolveDomainConnectStateCore(
  request: NextRequest,
  args: DomainActorArgs,
) {
  const state = request.nextUrl.searchParams.get("state");
  if (!state) {
    throw new ApiError({
      code: "bad_request",
      message: "Missing Domain Connect state",
    });
  }

  const parsed = parseDomainConnectState(state);
  if (!parsed) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid or expired Domain Connect state",
    });
  }

  if (parsed.organizationSlug !== args.organizationSlug) {
    throw new ApiError({
      code: "forbidden",
      message: "Domain Connect callback organization mismatch",
    });
  }

  if (!(await consumeNonce(parsed.nonce, parsed.expiresAt))) {
    throw new ApiError({
      code: "bad_request",
      message: "Domain Connect state has already been used",
    });
  }

  return { domainSlug: parsed.domainSlug };
}
