import { getImageUrl } from "@/lib/storage/imageUrl";

/** Banner sizing: 1600×400 recommended, object-cover center. */
export const BANNER_PRESETS: string[] = [
  "/banner/1.jpeg", // dark navy abstract
  "/banner/2.jpeg", // black minimal linework
  "/banner/3.jpeg", // glass office towers - enterprise
  "/banner/4.jpeg", // minimal white architecture
  "/banner/5.jpeg", // Manhattan skyline - investor vibe
  "/banner/12.jpeg", // Hvelv brand blue gradient
  "/banner/13.jpeg", // midnight slate + glow
  "/banner/14.jpeg", // emerald depth
  "/banner/15.jpeg", // royal violet
  "/banner/16.jpeg", // rosewood noir
  "/banner/17.jpeg", // amber gold
  "/banner/18.jpeg", // ocean teal glow
  "/banner/19.jpeg", // light mist (light-mode minimal)
  "/banner/20.jpeg", // midnight dot grid
  "/banner/21.jpeg", // slate diagonal lines
  "/banner/6.jpeg", // blue grain gradient
  "/banner/7.jpeg", // lilac arches
  "/banner/8.jpeg", // dusty blue blobs
  "/banner/9.jpeg", // colorful gradient bars
  "/banner/10.jpeg", // cozy office
  "/banner/11.jpeg", // retro desk in field
];

export function resolveBannerDisplayUrl(
  value: string | null | undefined,
): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  if (raw.startsWith("/")) return raw;
  return getImageUrl(raw) || raw;
}
