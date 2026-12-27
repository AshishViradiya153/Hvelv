import { msg } from "@lingui/core/macro";

import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";

export async function SkipLink() {
  const tr = await serverMsgTranslator();
  return (
    <a
      href="#main-content"
      className="focus:bg-background focus:ring-ring sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:m-4 focus:rounded-md focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:ring-2"
    >
      {tr(msg`Skip to main content`)}
    </a>
  );
}
