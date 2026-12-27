export const accountRoutes = {
  profile: "/account/profile",
  experience: "/account/experience",
  security: "/account/security",
  twoFactorSetup: "/account/security/two-factor/setup",
  passkeys: "/account/passkeys",
  back: "/organizations",
} as const;

export type AccountPage = Exclude<
  keyof typeof accountRoutes,
  "back" | "twoFactorSetup"
>;
