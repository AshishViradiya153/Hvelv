import { Button, Section, Text } from "react-email";

import { emailBaseTextStyle, emailTheme } from "../theme/email-theme";
import { EmailLink } from "./emailLink";

export function EmailSecondaryCallToAction({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Section style={{ margin: "0 0 24px 0" }}>
      <Text
        style={{
          ...emailBaseTextStyle,
          fontSize: emailTheme.font.size.md,
          fontWeight: emailTheme.font.weight.regular,
          color: emailTheme.font.colors.primary,
          lineHeight: emailTheme.font.lineHeight,
          margin: 0,
        }}
      >
        <EmailLink href={href} color={emailTheme.font.colors.highlighted}>
          {label}
        </EmailLink>
      </Text>
    </Section>
  );
}

const callToActionStyle = {
  ...emailBaseTextStyle,
  display: "block" as const,
  boxSizing: "border-box" as const,
  width: emailTheme.button.width,
  padding: emailTheme.button.padding,
  borderRadius: emailTheme.border.radius.md,
  border: `1px solid ${emailTheme.background.transparent.light}`,
  background: emailTheme.background.button,
  boxShadow: `0px 2px 4px 0px ${emailTheme.background.transparent.light}, 0px 0px 4px 0px ${emailTheme.background.transparent.medium}`,
  color: emailTheme.font.colors.inverted,
  fontSize: emailTheme.button.fontSize,
  fontWeight: emailTheme.font.weight.bold,
  lineHeight: emailTheme.font.lineHeight,
  textAlign: "center" as const,
  textDecoration: "none",
};

export function EmailCallToAction({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Section style={{ margin: "24px 0" }}>
      <Button href={href} style={callToActionStyle}>
        {label}
      </Button>
    </Section>
  );
}
