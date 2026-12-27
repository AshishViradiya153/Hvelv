import { msg } from "@lingui/core/macro";

export const WATERMARK_PLACEHOLDER_OPT = [
  { value: "{{link}}", label: msg`Link` },
  { value: "{{email}}", label: msg`Email` },
  { value: "{{date}}", label: msg`Date` },
  { value: "{{time}}", label: msg`Time` },
  { value: "{{ip}}", label: msg`IP Address` },
  { value: "{{company}}", label: msg`Company` },
  { value: "{{device}}", label: msg`Device` },
  { value: "{{expiry}}", label: msg`Expiry` },
  { value: "{{sessionId}}", label: msg`Session ID` },
  { value: "{{geo}}", label: msg`Location` },
] as const;

export const WATERMARK_POSITION_OPTIONS = [
  { value: "top-left", label: msg`Top Left` },
  { value: "top-center", label: msg`Top Center` },
  { value: "top-right", label: msg`Top Right` },
  { value: "center-left", label: msg`Center Left` },
  { value: "center", label: msg`Center` },
  { value: "center-right", label: msg`Center Right` },
  { value: "bottom-left", label: msg`Bottom Left` },
  { value: "bottom-center", label: msg`Bottom Center` },
  { value: "bottom-right", label: msg`Bottom Right` },
] as const;

export const WATERMARK_TILED_OPTION = msg`Tiled / Mosaic`;

export const WATERMARK_FONT_OPTIONS = [
  { value: "helvetica", label: msg`Helvetica` },
  { value: "liberation-sans", label: msg`Liberation Sans` },
  { value: "liberation-sans-bold", label: msg`Liberation Sans Bold` },
  { value: "liberation-sans-italic", label: msg`Liberation Sans Italic` },
  {
    value: "liberation-sans-bold-italic",
    label: msg`Liberation Sans Bold Italic`,
  },
] as const;

export const WATERMARK_APPLY_ON_OPTIONS = [
  { value: "both", label: msg`Viewing & Download` },
  { value: "view", label: msg`Viewing only` },
  { value: "download", label: msg`Download only` },
] as const;

export const WATERMARK_MANUAL_OPTION = msg`Add manually`;

export const CUSTOM_FIELD_TYPE_OPTIONS = [
  { value: "SHORT_TEXT", label: msg`Short Text` },
  { value: "LONG_TEXT", label: msg`Long Text` },
  { value: "NUMBER", label: msg`Number` },
  { value: "PHONE_NUMBER", label: msg`Phone Number` },
  { value: "URL", label: msg`URL` },
  { value: "CHECKBOX", label: msg`Checkbox` },
  { value: "SELECT", label: msg`Select` },
  { value: "MULTI_SELECT", label: msg`Multi-Select` },
] as const;
