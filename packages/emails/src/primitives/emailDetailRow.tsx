import { Text } from "react-email";

import {
  AUTH_EMAIL,
  emailBaseTextStyle,
  emailTheme,
} from "../theme/email-theme";

export function EmailDetailRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <Text
      style={{
        ...emailBaseTextStyle,
        margin: "0 0 8px 0",
        fontSize: emailTheme.font.size.lg,
        color: AUTH_EMAIL.muted,
      }}
    >
      <strong style={{ color: AUTH_EMAIL.text }}>{label}</strong> {value}
    </Text>
  );
}
