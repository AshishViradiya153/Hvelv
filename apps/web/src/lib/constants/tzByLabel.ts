import { formatInTimeZone } from "date-fns-tz";
import { enUS } from "date-fns/locale/en-US";

import { allIanaTz } from "@/lib/constants/ianaTz";
import {
  canonicalIanaTz,
  detectTz,
  type TzOption,
} from "@/lib/localization/tz";

export const TZ_LABEL_REFERENCE_MS = Date.UTC(2024, 6, 15, 12, 0, 0);

const BARE_OFFSET_NAME = /^GMT[+-]\d{2}:\d{2}$/;
const OFFSET_SUFFIX = /^GMT[+-]\d{1,2}$/;

/** Skip pure-offset Etc labels only; populated GMT-named zones stay selectable. */
function shouldSkipTimeZoneLabel(label: string): boolean {
  const tail = label.slice(11).trim();
  const separatorIndex = tail.lastIndexOf(" - ");
  const namePart = (
    separatorIndex === -1 ? tail : tail.slice(0, separatorIndex)
  ).trim();
  const locationPart =
    separatorIndex === -1 ? undefined : tail.slice(separatorIndex + 3).trim();
  if (BARE_OFFSET_NAME.test(namePart) && locationPart === undefined) {
    return true;
  }
  return locationPart !== undefined && OFFSET_SUFFIX.test(locationPart);
}

// Reference instant is fixed so labels never shift with the current date.
function tzLabel(
  ianaTimeZone: string,
  referenceMs: number = TZ_LABEL_REFERENCE_MS,
): string {
  const timeZoneWithGmtOffset = formatInTimeZone(
    referenceMs,
    ianaTimeZone,
    "(OOOO) zzzz",
    { locale: enUS },
  );
  const ianaTimeZoneParts = ianaTimeZone.split("/");
  const location =
    ianaTimeZoneParts.length > 1
      ? ianaTimeZoneParts.at(-1)?.replaceAll("_", " ")
      : undefined;

  if (!location || timeZoneWithGmtOffset.includes(location)) {
    return timeZoneWithGmtOffset;
  }

  return [timeZoneWithGmtOffset, location].join(" - ");
}

export const TZ_OPTS_BY_LABEL: Record<string, TzOption> = allIanaTz().reduce<
  Record<string, TzOption>
>((result, ianaTimeZone) => {
  // Canonical names only; aliases and pure-offset Etc zones excluded.
  const canonical = canonicalIanaTz(ianaTimeZone);
  if (
    (canonical !== undefined && canonical !== ianaTimeZone) ||
    /^Etc\/GMT[+-]/.test(ianaTimeZone)
  ) {
    return result;
  }
  const label = tzLabel(ianaTimeZone);

  if (shouldSkipTimeZoneLabel(label) || label in result) {
    return result;
  }

  result[label] = {
    label,
    value: ianaTimeZone,
  };
  return result;
}, {});

// Force literal UTC to own its (shared) label.
const UTC_LABEL = tzLabel("UTC");
if (TZ_OPTS_BY_LABEL[UTC_LABEL]?.value !== "UTC") {
  TZ_OPTS_BY_LABEL[UTC_LABEL] = { label: UTC_LABEL, value: "UTC" };
}

function findTzOption(ianaTimeZone: string): TzOption | undefined {
  return TZ_OPTS_BY_LABEL[tzLabel(ianaTimeZone)];
}

export function detectedTzLabel(): string {
  // Uncached: server cache would pin the host zone; browser cache goes stale.
  const detected = detectTz();
  return findTzOption(detected)?.label ?? detected;
}
