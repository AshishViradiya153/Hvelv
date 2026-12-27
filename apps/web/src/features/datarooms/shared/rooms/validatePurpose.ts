import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

import {
  DATA_ROOM_PURPOSE_VALUES,
  FLATTENED_PURPOSE_OPTIONS,
  getDataRoomPurposeTypes,
  isCustomDataRoomPurposeType,
} from "@/lib/constants/orgTypes";

const CUSTOM_PURPOSE_MIN = 2;
const CUSTOM_PURPOSE_MAX = 255;
const PURPOSE_SET = new Set<string>(DATA_ROOM_PURPOSE_VALUES);

export function validatePurpose(
  purpose?: string | null,
  purposeType?: string | null,
  customPurpose?: string | null,
): MessageDescriptor | null {
  const normalizedPurpose = purpose?.trim() ?? "";
  const normalizedType = purposeType?.trim() ?? "";
  const hasPurpose = normalizedPurpose.length > 0;
  const hasType = normalizedType.length > 0;

  if (!hasPurpose && !hasType) {
    if (customPurpose?.trim()) {
      return msg`customPurpose requires purposeType`;
    }
    return null;
  }
  // Allow purposeType without purpose (server stores only type); but not purpose without type
  if (hasPurpose && !hasType) {
    return msg`Both purpose and purposeType are required`;
  }
  if (hasPurpose && !PURPOSE_SET.has(normalizedPurpose)) {
    return msg`Invalid purpose`;
  }
  if (hasType) {
    if (
      !FLATTENED_PURPOSE_OPTIONS.some(
        (flattenedPurposeOption) =>
          flattenedPurposeOption.value === normalizedType,
      )
    ) {
      return msg`Invalid purposeType`;
    }
    if (hasPurpose) {
      const validTypes = getDataRoomPurposeTypes(normalizedPurpose).map(
        (t) => t.value,
      );
      if (!validTypes.includes(normalizedType)) {
        return msg`Invalid purposeType for the selected purpose`;
      }
    }
  }
  if (isCustomDataRoomPurposeType(normalizedType)) {
    const customTrimmed = customPurpose?.trim() ?? "";
    if (customTrimmed.length < CUSTOM_PURPOSE_MIN) {
      return msg`Custom purpose is required when 'Other' type is selected`;
    }
    if (customTrimmed.length > CUSTOM_PURPOSE_MAX) {
      return msg`Custom purpose must be 255 characters or fewer`;
    }
  }
  return null;
}

export function normalizePurposeInput(
  purposeType?: string | null,
  customPurpose?: string | null,
): { purposeType: string | null; customPurpose: string | null } {
  const normalizedType = purposeType?.trim() || null;
  if (!normalizedType || !isCustomDataRoomPurposeType(normalizedType)) {
    return { purposeType: normalizedType, customPurpose: null };
  }
  return {
    purposeType: normalizedType,
    customPurpose: customPurpose?.trim() || null,
  };
}
