import { DATA_ROOM_PURPOSES } from "./orgTypePurposes";

export const ORG_TYPES = [
  "Investment & Lending",
  "Financial Services",
  "Technology & Innovation",
  "Legal Services",
  "Corporate | Manufacturing & Distribution",
  "Life Sciences & Pharma | Healthcare",
  "Real Estate",
  "Professional Services & Consulting",
  "Education & Research",
  "Media & Entertainment",
  "Government & Public Sector",
  "Other",
] as const;

export type OrgType = (typeof ORG_TYPES)[number];

export const VALID_ORG_TYPES = ORG_TYPES.filter(
  (type) => type !== "Other",
) as OrgType[];

export { DATA_ROOM_PURPOSES };

export const DATA_ROOM_PURPOSE_VALUES = DATA_ROOM_PURPOSES.map(
  (dataRoomPurpose) => dataRoomPurpose.value,
);

export function getDataRoomPurposeTypes(
  purposeValue: string,
): readonly { value: string; label: string }[] {
  return (
    DATA_ROOM_PURPOSES.find(
      (dataRoomPurpose) => dataRoomPurpose.value === purposeValue,
    )?.types ?? []
  );
}

export function isCustomDataRoomPurposeType(typeValue: string): boolean {
  return typeValue === "OTHER" || typeValue.endsWith("_OTHER");
}

export type FlattenedPurposeOption = {
  value: string;
  label: string;
  purposeValue: string;
  purposeLabel: string;
  typeLabel: string;
};

export const FLATTENED_PURPOSE_OPTIONS: readonly FlattenedPurposeOption[] =
  DATA_ROOM_PURPOSES.flatMap((dataRoomPurpose) =>
    dataRoomPurpose.types.map((t) => ({
      value: t.value,
      label:
        dataRoomPurpose.value === "OTHER"
          ? t.label
          : `${dataRoomPurpose.label} > ${t.label}`,
      purposeValue: dataRoomPurpose.value,
      purposeLabel: dataRoomPurpose.label,
      typeLabel: t.label,
    })),
  );
