/* @license Enterprise */

"use client";

import { useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { CircleHelp } from "@hvelv/ui/components/icons";

interface SafeByDefaultCardProps {
  isPending: boolean;
  onOpenGuide: () => void;
}

export function SafeByDefaultCard({
  isPending,
  onOpenGuide,
}: SafeByDefaultCardProps) {
  const { t } = useLingui();

  return (
    <div className="bg-muted/30 rounded-md border p-3 text-sm">
      <div className="font-medium">{t`Safe by default`}</div>
      <div className="text-muted-foreground mt-1 text-xs leading-relaxed">
        {t`New uploads stay under your Hvelv prefix. Importing existing files is a separate opt-in below - we never delete originals.`}
      </div>
      <div className="mt-3 flex justify-end">
        <Button
          type="button"
          variant="outline"
          loading={isPending}
          disabled={isPending}
          onClick={onOpenGuide}
          icon={<CircleHelp className="h-4 w-4" />}
          text={t`Setup guide`}
        />
      </div>
    </div>
  );
}
