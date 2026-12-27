import "server-only";

import { headers } from "next/headers";

import { AppearanceBootInjector } from "@/features/viewer/components/app/branding/AppearanceBootInjector";
import { appearanceBootScript } from "@/features/viewer/server/branding/viewerAppearanceBoot";
import {
  normalizeAppearanceMode,
  type ViewerBrandKit,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";

export async function ViewerAppearanceBootScript({
  brandKit,
}: {
  brandKit?: ViewerBrandKit | null | undefined;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const code = appearanceBootScript(
    normalizeAppearanceMode(brandKit?.appearanceMode),
  );
  return <AppearanceBootInjector code={code} nonce={nonce} />;
}
