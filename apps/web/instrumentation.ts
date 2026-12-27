export async function register() {
  if (process.env["NEXT_RUNTIME"] === "nodejs") {
    process.env["TZ"] = "UTC";
    await import("@/lib/env");
    const { warnTrustedProxyHeader } =
      await import("./src/lib/env/warnTrustedProxyHeader");
    warnTrustedProxyHeader();
    if (
      process.env.NODE_ENV === "production" &&
      process.env["NEXT_PHASE"] !== "phase-production-build"
    ) {
      if (process.env["SKIP_ENV_VALIDATION"] === "true") {
        throw new Error("SKIP_ENV_VALIDATION must not be true in production");
      }
      const { assertEmailConfigured } =
        await import("./src/lib/env/assertEmailConfigured");
      assertEmailConfigured();
    }
  }
}
