import { Trans } from "@lingui/react/macro";
import { setI18n } from "@lingui/react/server";

import { FileQuestion } from "@hvelv/ui/components/icons";

import { getServerLinguiCatalog } from "@/lib/i18n/serverLingui";

export default async function DataroomNotFound() {
  // notFound() boundaries can render in a separate RSC cache scope from the
  // root layout, where `Trans` has no i18n instance. Seed it here.
  const { i18n } = await getServerLinguiCatalog();
  setI18n(i18n);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="flex items-center gap-2">
        <FileQuestion className="text-muted-foreground h-4 w-4" />
        <div className="text-sm font-medium">
          <Trans>Dataroom not found</Trans>
        </div>
      </div>
      <p className="text-muted-foreground max-w-[520px] text-xs leading-relaxed">
        <Trans>
          This dataroom doesn&apos;t exist or you don&apos;t have access.
        </Trans>
      </p>
    </div>
  );
}
