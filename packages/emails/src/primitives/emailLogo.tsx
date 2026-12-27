import { Img } from "react-email";

import { EMAIL_LOGO_URL } from "../theme/email-theme";

const logoStyle = {
  marginBottom: "32px",
  borderRadius: "0px",
};

export function EmailLogo() {
  return (
    <Img
      src={EMAIL_LOGO_URL}
      alt="Hvelv"
      width="36"
      height="36"
      style={logoStyle}
    />
  );
}
