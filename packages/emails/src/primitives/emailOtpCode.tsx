import { Section, Text } from "react-email";

import { AUTH_EMAIL, emailTheme } from "../theme/email-theme";

export function EmailOtpCode({ code }: { code: string }) {
  return (
    <Section style={{ textAlign: "center", margin: "28px 0" }}>
      <Text
        style={{
          fontSize: "32px",
          fontWeight: 700,
          letterSpacing: "0.2em",
          color: AUTH_EMAIL.text,
          margin: 0,
          fontFamily: emailTheme.font.monoFamily,
          lineHeight: emailTheme.font.lineHeight,
        }}
      >
        {code}
      </Text>
    </Section>
  );
}
