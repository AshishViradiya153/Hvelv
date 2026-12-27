import { useMemo } from "react";

import { utcToPickerAt } from "@/lib/localization/pickerShift";

export function usePickerAtBounds(
  timeZone: string,
  minDate?: Date,
  maxDate?: Date,
) {
  const minAt = useMemo(
    () => (minDate ? utcToPickerAt(minDate, timeZone) : undefined),
    [minDate, timeZone],
  );
  const maxAt = useMemo(
    () => (maxDate ? utcToPickerAt(maxDate, timeZone) : undefined),
    [maxDate, timeZone],
  );

  return {
    minAt,
    maxAt,
    nowAt: utcToPickerAt(new Date(), timeZone),
  };
}
