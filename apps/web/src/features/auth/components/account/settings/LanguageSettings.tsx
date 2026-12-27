"use client";

import { Trans } from "@lingui/react/macro";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";
import { usePersistLanguage } from "@/hooks/preferences/usePersistLanguage";
import {
  useLanguageOptions,
  useLanguageSelectLabels,
} from "@/lib/i18n/useLanguageSelectOptions";

export function LanguageSettings() {
  const { currentLanguage, changeLanguage, busy } = usePersistLanguage({
    showSuccessToast: true,
  });
  const labels = useLanguageSelectLabels();
  const options = useLanguageOptions();

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Language</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>
            Choose your preferred interface language for the dashboard.
          </Trans>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-y-2 border-b px-6 py-4 last:border-none">
        <div className="flex flex-col gap-2 md:grid md:grid-cols-12">
          <div className="col-span-4 flex flex-col gap-2">
            <span className="text-sm font-medium">
              <Trans>Language</Trans>
            </span>
          </div>
          <div className="col-span-8 flex flex-col gap-1">
            <DropdownSelect
              value={currentLanguage}
              placeholder={labels.selectPlaceholder}
              options={options}
              disabled={busy}
              triggerClassName="w-full md:w-[240px]"
              onValueChange={(v) => {
                if (v == null) return;
                void changeLanguage(v);
              }}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
