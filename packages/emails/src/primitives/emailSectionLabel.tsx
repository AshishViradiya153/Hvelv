import type { ReactNode } from "react";
import { Text } from "react-email";

import {
  AUTH_EMAIL,
  emailBaseTextStyle,
  emailTheme,
} from "../theme/email-theme";

export function EmailSectionLabel({ children }: { children: ReactNode }) {
  return (
    <Text
      style={{
        ...emailBaseTextStyle,
        fontSize: emailTheme.font.size.md,
        fontWeight: emailTheme.font.weight.bold,
        color: AUTH_EMAIL.muted,
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        margin: "0 0 10px 0",
      }}
    >
      {children}
    </Text>
  );
}
