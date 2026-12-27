import { EEA_UK_CH_COUNTRIES } from "@/lib/constants/countries";

export const REGION_OPTIONS = [
  { value: "ap-southeast-4", label: "Australia" },
  { value: "ca-central-1", label: "Canada" },
  { value: "eu-central-1", label: "Europe" },
  { value: "ap-east-1", label: "Hong Kong" },
  { value: "ap-south-1", label: "India" },
  { value: "il-central-1", label: "Israel" },
  { value: "ap-northeast-1", label: "Japan" },
  { value: "ap-southeast-6", label: "New Zealand" },
  { value: "ap-southeast-1", label: "Singapore" },
  { value: "us-east-1", label: "USA" },
] as const;

export type RegionCode = (typeof REGION_OPTIONS)[number]["value"];

/** Tuple for zod `z.enum` - keep in sync via REGION_OPTIONS. */
export const REGION_CODES = REGION_OPTIONS.map(
  (regionOption) => regionOption.value,
) as [RegionCode, ...RegionCode[]];

export const DEFAULT_REGION: RegionCode = "eu-central-1";

const OPTION_LABELS = Object.fromEntries(
  REGION_OPTIONS.map((regionOption) => [
    regionOption.value,
    regionOption.label,
  ]),
) as Partial<Record<RegionCode, string>>;

export function regionLabel(
  code: string | null | undefined,
  fallback = "",
): string {
  if (!code) return fallback;
  return OPTION_LABELS[code as RegionCode] ?? fallback;
}

const REGION_COORDS: Record<RegionCode, [number, number]> = {
  "eu-central-1": [50.1109, 8.6821],
  "us-east-1": [38.9072, -77.0369],
  "ca-central-1": [43.6532, -79.3832],
  "ap-south-1": [19.076, 72.8777],
  "ap-east-1": [22.3193, 114.1694],
  "ap-southeast-1": [1.3521, 103.8198],
  "ap-southeast-4": [-37.8136, 144.9631],
  "ap-southeast-6": [-36.8485, 174.7633],
  "ap-northeast-1": [35.6762, 139.6503],
  "il-central-1": [32.0853, 34.7818],
};

export function regionGlobeFocus(code: string | null | undefined) {
  if (!code || !(code in REGION_COORDS)) return null;
  return {
    location: REGION_COORDS[code as RegionCode],
    label: regionLabel(code),
  };
}

const MIDDLE_EAST = new Set([
  "AE",
  "SA",
  "KW",
  "QA",
  "BH",
  "OM",
  "YE",
  "IQ",
  "IR",
  "JO",
  "LB",
  "SY",
  "PS",
  "IL",
  "TR",
]);

const NORTH_AMERICA = new Set([
  "US",
  "CA",
  "MX",
  "GT",
  "BZ",
  "SV",
  "HN",
  "NI",
  "CR",
  "PA",
]);

const ASIA_PACIFIC = new Set([
  "IN",
  "CN",
  "HK",
  "MO",
  "TW",
  "JP",
  "KR",
  "SG",
  "MY",
  "TH",
  "VN",
  "PH",
  "ID",
  "BN",
  "AU",
  "NZ",
  "PK",
  "BD",
  "LK",
  "NP",
  "MM",
  "KH",
  "LA",
]);

/** SE Asia → Singapore (closest selectable). */
const SE_ASIA = new Set([
  "SG",
  "MY",
  "ID",
  "TH",
  "VN",
  "PH",
  "KH",
  "LA",
  "MM",
  "BN",
]);

/** Greater China → Hong Kong. */
const GREATER_CHINA = new Set(["CN", "HK", "MO", "TW"]);

const EUROPE = new Set<string>([...EEA_UK_CH_COUNTRIES, "RU", "UA", "BY"]);

function fromCountry(country: string): RegionCode | null {
  const code = country.toUpperCase();

  if (MIDDLE_EAST.has(code)) return "il-central-1";
  if (NORTH_AMERICA.has(code)) {
    return code === "CA" ? "ca-central-1" : "us-east-1";
  }
  if (ASIA_PACIFIC.has(code)) {
    if (GREATER_CHINA.has(code)) return "ap-east-1";
    if (SE_ASIA.has(code)) return "ap-southeast-1";
    if (code === "KR" || code === "JP") return "ap-northeast-1";
    if (code === "AU") return "ap-southeast-4";
    if (code === "NZ") return "ap-southeast-6";
    return "ap-south-1"; // South Asia (IN, PK, BD, …)
  }
  if (EUROPE.has(code)) return "eu-central-1";

  return null;
}

/** Suggest from geo country / continent (Vercel: EU, NA, AS, …). */
export function getSuggestedRegion(
  country?: string | null,
  continent?: string | null,
): RegionCode {
  if (country) {
    const match = fromCountry(country);
    if (match) return match;
  }

  if (continent) {
    const c = continent.toUpperCase();
    if (c === "NA" || c === "NORTH AMERICA") return "us-east-1";
    if (c === "AS" || c === "ASIA") return "ap-south-1";
    if (c === "EU" || c === "EUROPE") return "eu-central-1";
    if (c === "SA" || c === "SOUTH AMERICA") return "us-east-1";
    if (c === "AF" || c === "AFRICA") return "eu-central-1";
    if (c === "OC" || c === "OCEANIA") return "ap-southeast-4";
  }

  return DEFAULT_REGION;
}
