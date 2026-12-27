import "server-only";

import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { getAuthenticatorName, passkey } from "@better-auth/passkey";
import { waitUntil } from "@vercel/functions";
import { betterAuth, type User } from "better-auth";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import {
  emailOTP,
  lastLoginMethod,
  organization,
  twoFactor,
} from "better-auth/plugins";

import { db, digestIdentifier } from "@hvelv/db";
import {
  Account,
  createId,
  Invitation,
  Member,
  Organization as OrganizationTable,
  Passkey,
  Session,
  twoFactor as twoFactorTable,
  User as UserTable,
  Verification,
} from "@hvelv/db/schema";

import { accountRateLimit } from "@/features/auth/server/core/accountRateLimit";
import {
  authorizeOrgCreation,
  releaseOrgCreationLock,
} from "@/features/auth/server/core/organizationCreateGate";
import { generateAppleClientSecret } from "@/features/auth/server/oauth/appleClientSecret";
import { passwordPolicy } from "@/features/auth/server/password/passwordPolicy";
import { secondaryStorage } from "@/features/auth/server/session/cookies/secondaryStorage";
import { invalidateMembership } from "@/features/auth/server/session/gateway/membershipCache";
import { hashSessionTokens } from "@/features/auth/server/session/hashSessionTokens";
import { blockPasswordReuse } from "@/features/auth/server/two-factor/plugins/blockPasswordReuse";
import { notifyAccountSecurityEvent } from "@/features/auth/server/two-factor/plugins/securityNotify.ts";
import { twoFactorGate } from "@/features/auth/server/two-factor/plugins/twoFactorGate";
import { twoFactorRecovery } from "@/features/auth/server/two-factor/plugins/twoFactorRecovery";
import { LOG_IN_PATH } from "@/features/auth/shared/core/authRoutes.ts";
import { EMAIL_OTP_LENGTH } from "@/features/auth/shared/messages/authFlowMessages.ts";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/features/auth/shared/password/passwordRequirements.ts";
import { betterAuthRoles } from "@/features/auth/shared/roles/betterAuthRoles";
import {
  PASSWORDLESS_2FA_MANAGEMENT,
  TRUST_DEVICE_MAX_AGE_SEC,
  TWO_FACTOR_ISSUER,
  TWO_FACTOR_RATE_LIMITS,
} from "@/features/auth/shared/two-factor/twoFactorPolicy.ts";
import {
  invitationLimitFor,
  membershipLimitFor,
  seatCounts,
} from "@/features/billing/server";
import { invalidateOrgRefs } from "@/features/content/server";
import { sendAuthEmailOtp } from "@/lib/emails/sendOtp";
import { env } from "@/lib/env";
import { getAppOrigin, isProduction } from "@/lib/env/envAccessors";
import { ipAddressHeaders, usableTrustedProxyCidrs } from "@/lib/utils/getIp";
import { assertRetried } from "@/lib/utils/retry";
import { accountRoutes } from "@/lib/utils/routes/accountRoutes";

import { sendInvitationEmail } from "./authEmail";
import {
  onExistingUserSignUp,
  sendResetPassword,
  sendVerificationEmail,
} from "./authEmailCallbacks";
import {
  getAuthTrustedOrigins,
  getWebAuthnOrigins,
  getWebAuthnRpId,
} from "./authOrigins";
import { appleOAuth, googleOAuth, linkedInOAuth } from "./authProviders";

const appleOAuthClient = appleOAuth;

export const auth = betterAuth({
  appName: "Hvelv",
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: (request?: Request) => getAuthTrustedOrigins(request),
  disabledPaths: [
    "/organization/invite-member",
    "/organization/update",
    "/organization/update-member-role",
    "/organization/remove-member",
    "/organization/leave",
    "/organization/cancel-invitation",
    "/organization/reject-invitation",
    "/organization/create",
    // BA org reads return raw Organization.metadata (incl. customer
    // storage targeting) to any member, bypassing the app sanitizer;
    // the app serves sanitized org reads via /api/organization.
    "/organization/get-organization",
    "/organization/get-full-organization",
    "/organization/list",
    // set-active returns the raw org row too; /api/organization/set-active
    // proxies it server-side and forwards only session cookies.
    "/organization/set-active",
    // would bypass them entirely.
    "/organization/create-role",
    "/organization/update-role",
    "/organization/delete-role",
    "/organization/create-team",
    "/organization/update-team",
    // BA's team-delete route is remove-team (there is no delete-team path).
    "/organization/remove-team",
    "/organization/add-team-member",
    "/organization/remove-team-member",
    "/organization/set-active-team",
    // endpoint would bypass our seat caps and in-house invite flow.
    "/organization/accept-invitation",
    // Raw BA org delete/list/get bypass the app deletion pipeline
    // (fresh-session step-up, Stripe cancel, storage purge, final webhook)
    // and the sanitized org reads; app owns both via server actions.
    "/organization/delete",
    "/organization/list-members",
    "/organization/list-invitations",
    "/organization/list-user-invitations",
    "/organization/get-invitation",
    "/organization/get-active-member",
    "/organization/get-active-member-role",
    "/organization/get-role",
    "/organization/list-roles",
    "/organization/list-teams",
    "/organization/list-team-members",
    "/organization/list-user-teams",
    // Account deletion is app-owned (checkAccount + trigger task).
    "/delete-user",
    "/delete-user/callback",
    // No first-party caller (emailed reset flow revokes sessions);
    // raw endpoint is an oracle and skips session revocation.
    "/change-password",
    // Email verification uses BA's endpoint directly (custom flow deleted).
    // Email-OTP reset stays disabled: BA persists undeliverable guessable OTPs.
    // Password reset uses the emailed-token flow instead.
    "/email-otp/request-password-reset",
    "/email-otp/reset-password",
    "/forget-password/email-otp",
    // By-token session ops break with hashed tokens; id-based ops still work.
    "/list-sessions",
    "/revoke-session",
    "/revoke-other-sessions",
    "/revoke-sessions",
    // No first-party caller; app permission checks are server-side.
    "/organization/has-permission",
  ],
  onAPIError: {
    errorURL: `${getAppOrigin()}${LOG_IN_PATH}`,
  },
  database: hashSessionTokens(
    drizzleAdapter(db, {
      provider: "pg",
      schema: {
        User: UserTable,
        Session,
        Account,
        Verification,
        Organization: OrganizationTable,
        Member,
        Invitation,
        Passkey,
        twoFactor: twoFactorTable,
      },
    }),
  ),
  secondaryStorage,
  verification: {
    modelName: "Verification",
    // DB is durable; Redis only caches. Keeps 2FA leases readable.
    storeInDatabase: true,
    // Bearer identifiers stored as keyed HMAC digests.
    storeIdentifier: {
      hash: (identifier: string) =>
        Promise.resolve(digestIdentifier(identifier)),
    },
  },
  rateLimit: secondaryStorage
    ? {
        storage: "secondary-storage" as const,
        customRules: {
          "/sign-in/email": { window: 60, max: 5 },
          // These mail a caller-named address; tighter than the default.
          "/sign-up/email": { window: 60, max: 5 },
          "/send-verification-email": { window: 60, max: 3 },
          "/email-otp/send-verification-otp": { window: 60, max: 3 },
          "/sign-in/email-otp": { window: 60, max: 5 },
          "/request-password-reset": { window: 60, max: 3 },
          "/forget-password*": { window: 60, max: 3 },
          "/two-factor/verify-*": {
            window: TWO_FACTOR_RATE_LIMITS.verify.window,
            max: TWO_FACTOR_RATE_LIMITS.verify.max,
          },
          "/two-factor/recover": { window: 60, max: 5 },
          "/two-factor/enable": {
            window: TWO_FACTOR_RATE_LIMITS.manage.window,
            max: TWO_FACTOR_RATE_LIMITS.manage.max,
          },
          "/two-factor/disable": {
            window: TWO_FACTOR_RATE_LIMITS.manage.window,
            max: TWO_FACTOR_RATE_LIMITS.manage.max,
          },
          "/two-factor/get-totp-uri": {
            window: TWO_FACTOR_RATE_LIMITS.manage.window,
            max: TWO_FACTOR_RATE_LIMITS.manage.max,
          },
          "/two-factor/generate-backup-codes": {
            window: TWO_FACTOR_RATE_LIMITS.manage.window,
            max: TWO_FACTOR_RATE_LIMITS.manage.max,
          },
          "/passkey/generate-authenticate-options": { window: 60, max: 10 },
          "/passkey/generate-register-options": { window: 60, max: 10 },
          "/passkey/verify-authentication": { window: 60, max: 10 },
          "/passkey/verify-registration": { window: 60, max: 10 },
        },
      }
    : undefined,
  session: {
    modelName: "Session",
    // freshAge = re-auth; cookieCache = identity.
    expiresIn: 60 * 60 * 24 * 7,
    freshAge: 60 * 15,
    updateAge: 60 * 60 * 24,
    storeSessionInDatabase: true,
    preserveSessionInDatabase: false,
    cookieCache: {
      // Disabled: every getSession() rewrites session_data, and each changed
      // cookie makes Next.js re-refresh the route forever after org creation.
      enabled: false,
    },
  },
  account: {
    modelName: "Account",
    encryptOAuthTokens: true,
    // Pin BA's current (safe) defaults explicitly: implicit linking
    // requires a provider-verified email AND a locally verified account;
    // upgrading BA must not silently widen account-linking.
    accountLinking: {
      requireLocalEmailVerified: true,
      trustedProviders: [],
      allowDifferentEmails: false,
      allowUnlinkingAll: false,
      updateUserInfoOnLink: false,
    },
  },
  advanced: {
    database: {
      // UUIDv7 like every other table.
      generateId: () => createId(),
      joins: true,
    },
    useSecureCookies: isProduction(),
    cookiePrefix: "hvelv",
    // Pin cookie attrs explicitly: BA defaults are correct in this version
    // but an upgrade changing them would silently weaken every session.
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    },
    ipAddress: {
      // Same source as lib/utils/getIp; no trusted proxy ⇒ shared bucket.
      ipAddressHeaders: ipAddressHeaders(),
      ...(() => {
        const trustedProxies = usableTrustedProxyCidrs();
        return trustedProxies.length > 0 ? { trustedProxies } : {};
      })(),
      // One IPv6 client owns a /64.
      ipv6Subnet: 64,
      disableIpTracking: false,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user: User) => {
          if (!user.name || user.name.trim() === "") {
            const nameFromEmail = user.email.split("@")[0] || "Customer";
            return {
              data: {
                ...user,
                name: nameFromEmail,
              },
            };
          }
          return { data: user };
        },
      },
    },
    session: {
      create: {
        before: async (session: {
          userId: string;
          expiresAt: Date;
          token: string;
          ipAddress?: string | null | undefined;
          userAgent?: string | null | undefined;
          activeOrganizationId?: string | null | undefined;
        }) => {
          const user = await db.query.User.findFirst({
            columns: { lastActiveOrganizationId: true },
            where: { id: session.userId },
          });
          let activeOrganizationId = user?.lastActiveOrganizationId ?? null;
          if (activeOrganizationId) {
            // Default org must still be a membership; this is the last defence.
            const defaultMembership = await db.query.Member.findFirst({
              columns: { id: true },
              where: {
                userId: session.userId,
                organizationId: activeOrganizationId,
              },
            });
            if (!defaultMembership) activeOrganizationId = null;
          }
          if (!activeOrganizationId) {
            const member = await db.query.Member.findFirst({
              columns: { organizationId: true },
              where: { userId: session.userId },
              orderBy: { createdAt: "asc" },
            });
            activeOrganizationId = member?.organizationId ?? null;
          }
          return {
            data: {
              ...session,
              activeOrganizationId,
            },
          };
        },
      },
    },
  },
  user: {
    modelName: "User",
    additionalFields: {
      lastActiveOrganizationId: {
        type: "string",
        // Server-managed; clients must not set it.
        input: false,
        required: false,
      },
    },
    changeEmail: {
      enabled: true,
    },
  },
  emailVerification: {
    // No session on verify: attacker links would log the victim in.
    autoSignInAfterVerification: false,
    // Re-mail blocked unverified OAuth sign-ins instead of dead-ending.
    sendOnSignIn: true,
    sendVerificationEmail,
  },
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    requireEmailVerification: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    resetPasswordTokenExpiresIn: 60 * 60,
    customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
      ...coreFields,
      twoFactorEnabled: false,
      ...additionalFields,
      id,
    }),
    onExistingUserSignUp,
    sendResetPassword,
    revokeSessionsOnPasswordReset: true,
  },
  plugins: [
    lastLoginMethod(),
    accountRateLimit(),
    passwordPolicy(),
    blockPasswordReuse(),
    emailOTP({
      async sendVerificationOTP({ email, otp, type }) {
        // Sign-in only; other flows use their own link endpoints.
        // Fail loudly for forget-password instead of silently succeeding
        // while BA has already stored an undeliverable OTP.
        if (type === "forget-password") {
          throw new Error("Email OTP password reset is not enabled");
        }
        if (type !== "sign-in") return;
        await sendAuthEmailOtp(email, otp);
      },
      otpLength: EMAIL_OTP_LENGTH,
      expiresIn: 60 * 5,
      allowedAttempts: 3,
      // AES-GCM at rest, not unsalted SHA-256.
      storeOTP: "encrypted",
    }),
    // activeOrganizationId via the organization plugin (no customSession).
    organization({
      ...betterAuthRoles,
      schema: {
        organization: { modelName: "Organization" },
        member: { modelName: "Member" },
        invitation: { modelName: "Invitation" },
      },
      sendInvitationEmail,
      allowUserToCreateOrganization: true,
      // Belt-and-braces with disabledPaths: org deletion only via the
      // app pipeline (lib/actions/org.ts -> delete-organization task).
      disableOrganizationDeletion: true,
      // Function form (number = page size); seats cap members + invites.
      membershipLimit: async (_user, organization) =>
        membershipLimitFor(await seatCounts(organization.id)),
      invitationExpiresIn: 60 * 60 * 48,
      cancelPendingInvitationsOnReInvite: true,
      creatorRole: "owner",
      invitationLimit: async ({ organization }) =>
        invitationLimitFor(await seatCounts(organization.id)),
      organizationHooks: {
        beforeCreateOrganization: async ({ organization, user }) =>
          authorizeOrgCreation({ organization, user }),
        afterCreateOrganization: async ({ organization, user }) => {
          try {
            await assertRetried(
              async () => {
                await invalidateOrgRefs(user.id);
                // Bust any negative (org_missing) entry cached for this slug
                // by a pre-creation probe, or the new org 404s until TTL.
                await invalidateMembership({
                  userId: user.id,
                  organizationId: organization.id,
                  slug: organization.slug,
                });
              },
              {
                label: "auth.afterCreateOrganization",
                context: { userId: user.id },
              },
            );
          } finally {
            await releaseOrgCreationLock(user.id).catch(() => undefined);
          }
        },
        // Membership lifecycle is app-owned; BA org hooks were unreachable
        // (HTTP paths disabled) and duplicated side-effects — removed.
      },
    }),
    passkey({
      rpID: getWebAuthnRpId(),
      rpName: "Hvelv",
      origin: getWebAuthnOrigins(),
      // Discoverable passkeys + UV required (enforced by the
      // afterVerification hooks below, not by the BA patch).
      authenticatorSelection: {
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required",
      },
      advanced: {
        webAuthnChallengeCookie: "passkey_challenge",
      },
      schema: {
        passkey: { modelName: "Passkey" },
      },
      registration: {
        // Verify-time pins match the generate-time patch ([-7,-257]).
        supportedAlgorithmIDs: [-7, -257],
        afterVerification: async ({ verification, user, clientData }) => {
          // Double-check UV despite the patch.
          if (!verification.registrationInfo?.userVerified) {
            throw new APIError("UNAUTHORIZED", {
              message:
                "Verify your identity with a PIN or biometric to register this passkey.",
              code: "PASSKEY_USER_VERIFICATION_REQUIRED",
            });
          }
          const aaguid = verification.registrationInfo.aaguid;
          const name = getAuthenticatorName(aaguid);
          // Added-alert on every enrollment path. The affected user gets
          // first-person copy; audit admins get a distinct third-person copy.
          waitUntil(
            notifyAccountSecurityEvent({
              userId: user.id,
              bodyKey: "passkeyAdded",
              deepLink: accountRoutes.passkeys,
              dedupeKey: `security:passkey:added:${clientData.id}`,
            }),
          );
          return name ? { name } : undefined;
        },
      },
      authentication: {
        afterVerification: async ({ verification }) => {
          // Double-check UV despite the patch.
          if (!verification.authenticationInfo.userVerified) {
            throw new APIError("UNAUTHORIZED", {
              message:
                "Verify your identity with a PIN or biometric to use this passkey.",
              code: "PASSKEY_USER_VERIFICATION_REQUIRED",
            });
          }
        },
      },
    }),
    twoFactorGate(),
    twoFactorRecovery(),
    twoFactor({
      issuer: TWO_FACTOR_ISSUER,
      allowPasswordless: PASSWORDLESS_2FA_MANAGEMENT,
      trustDeviceMaxAge: TRUST_DEVICE_MAX_AGE_SEC,
    }),
    nextCookies(),
  ],
  socialProviders: {
    ...(googleOAuth
      ? {
          google: {
            clientId: googleOAuth.clientId,
            clientSecret: googleOAuth.clientSecret,
            accessType: "offline",
            prompt: "select_account consent",
            // Unverified Google profiles get no session;
            // sendOnSignIn re-mails the verification link.
            requireEmailVerification: true,
          },
        }
      : {}),
    ...(linkedInOAuth
      ? {
          linkedin: {
            clientId: linkedInOAuth.clientId,
            clientSecret: linkedInOAuth.clientSecret,
            requireEmailVerification: true,
          },
        }
      : {}),
    // Apple: no requireEmailVerification (sub-bound identity, relay
    // email); implicit linking still requires provider-verified email.
    ...(appleOAuthClient
      ? {
          apple: async () => {
            const appBundleIdentifier = env.APPLE_APP_BUNDLE_IDENTIFIER?.trim();
            return {
              clientId: appBundleIdentifier
                ? [appleOAuthClient.clientId, appBundleIdentifier]
                : appleOAuthClient.clientId,
              clientSecret: await generateAppleClientSecret({
                clientId: appleOAuthClient.clientId,
                teamId: appleOAuthClient.teamId,
                keyId: appleOAuthClient.keyId,
                privateKey: appleOAuthClient.privateKey,
              }),
              // Email only on first consent; Account.sub matches.
              mapProfileToUser: (profile) => ({
                email:
                  profile.email ?? `${profile.sub}@apple.placeholder.local`,
              }),
            };
          },
        }
      : {}),
  },
});

export type Auth = typeof auth;
