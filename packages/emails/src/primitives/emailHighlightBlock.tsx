import { Text } from "react-email";

import { emailBaseTextStyle, emailTheme } from "../theme/email-theme";
import { EmailHighlightedContainer } from "./emailHighlightedContainer";
import { EmailSectionLabel } from "./emailSectionLabel";
import { EmailShadowText } from "./emailShadowText";

export function EmailHighlightBlock({
  label,
  content,
  meta,
}: {
  label: string;
  content: string;
  meta?: string | undefined;
}) {
  return (
    <EmailHighlightedContainer>
      <EmailSectionLabel>{label}</EmailSectionLabel>
      <Text
        style={{
          ...emailBaseTextStyle,
          fontSize: emailTheme.font.size.lg,
          color: emailTheme.font.colors.highlighted,
          margin: 0,
          lineHeight: emailTheme.font.lineHeight,
          whiteSpace: "pre-wrap",
        }}
      >
        {content}
      </Text>
      {meta ? (
        <EmailShadowText>
          <span
            style={{ display: "block", marginTop: "12px", marginBottom: 0 }}
          >
            {meta}
          </span>
        </EmailShadowText>
      ) : null}
    </EmailHighlightedContainer>
  );
}
