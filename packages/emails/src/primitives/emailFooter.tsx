import { Fragment } from "react";
import type { I18n } from "@lingui/core";
import { Column, Container, Row } from "react-email";

import { authMsgs } from "../lib/authMessages";
import {
  HVELV_ADDRESS_LINES,
  HVELV_GITHUB_URL,
  HVELV_MAPS_URL,
  HVELV_WEBSITE_URL,
  SUPPORT_EMAIL,
} from "../lib/emailConstants";
import { emailTheme } from "../theme/email-theme";
import { EmailLink } from "./emailLink";
import { EmailShadowText } from "./emailShadowText";

const footerContainerStyle = {
  marginTop: "32px",
  paddingTop: "24px",
  borderTop: `1px solid ${emailTheme.border.color.highlighted}`,
};

export function EmailFooter({
  i18n,
  manageUrl,
}: {
  i18n: I18n;
  manageUrl?: string | undefined;
}) {
  return (
    <Container style={footerContainerStyle}>
      {manageUrl ? (
        <EmailShadowText>
          <EmailLink
            href={manageUrl}
            ariaLabel={i18n._(authMsgs.manageNotificationsAria)}
          >
            {i18n._(authMsgs.footerManageNotifications)}
          </EmailLink>
        </EmailShadowText>
      ) : null}
      <Row>
        <Column>
          <EmailShadowText>
            <EmailLink
              href={HVELV_WEBSITE_URL}
              ariaLabel={i18n._(authMsgs.footerWebsiteAria)}
            >
              {i18n._(authMsgs.footerWebsite)}
            </EmailLink>
          </EmailShadowText>
        </Column>
        <Column>
          <EmailShadowText>
            <EmailLink
              href={HVELV_GITHUB_URL}
              ariaLabel={i18n._(authMsgs.footerGithubAria)}
            >
              {i18n._(authMsgs.footerGithub)}
            </EmailLink>
          </EmailShadowText>
        </Column>
        <Column>
          <EmailShadowText>
            <EmailLink
              href={`mailto:${SUPPORT_EMAIL}`}
              ariaLabel={i18n._(authMsgs.footerSupportAria)}
            >
              {i18n._(authMsgs.footerSupport)}
            </EmailLink>
          </EmailShadowText>
        </Column>
      </Row>
      <EmailShadowText>
        <>
          {i18n._(authMsgs.footerTagline)}
          <br />
          <EmailLink
            href={HVELV_MAPS_URL}
            ariaLabel={i18n._(authMsgs.footerAddressAria)}
          >
            {HVELV_ADDRESS_LINES.map((line, index) => (
              <Fragment key={line}>
                {index > 0 ? <br /> : null}
                {line}
              </Fragment>
            ))}
          </EmailLink>
        </>
      </EmailShadowText>
    </Container>
  );
}
