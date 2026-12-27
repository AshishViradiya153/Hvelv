import { getTimezoneOffset } from "date-fns-tz";

import {
  TZ_LABEL_REFERENCE_MS,
  TZ_OPTS_BY_LABEL,
} from "@/lib/constants/tzByLabel";
import type { TzOption } from "@/lib/localization/tz";

const TZ_LABEL_REFERENCE_DATE = new Date(TZ_LABEL_REFERENCE_MS);

export const TZ_OPTIONS: TzOption[] = Object.values(TZ_OPTS_BY_LABEL).sort(
  (optionA, optionB) => {
    const offsetDiff =
      getTimezoneOffset(optionA.value, TZ_LABEL_REFERENCE_DATE) -
      getTimezoneOffset(optionB.value, TZ_LABEL_REFERENCE_DATE);
    return offsetDiff === 0
      ? optionA.label.localeCompare(optionB.label)
      : offsetDiff;
  },
);
