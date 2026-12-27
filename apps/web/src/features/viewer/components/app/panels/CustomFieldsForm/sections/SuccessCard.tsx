"use client";

import { useLingui } from "@lingui/react/macro";

import { Card, CardContent } from "@hvelv/ui/components/card";
import { CheckCircle2 } from "@hvelv/ui/components/icons";

export function SuccessCard() {
  const { t } = useLingui();

  return (
    <div
      className="flex h-full w-full items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="success-title"
    >
      <Card className="w-full max-w-md">
        <CardContent className="p-6">
          <div className="flex flex-col items-center justify-center text-center">
            <div className="bg-primary/10 mb-4 flex h-16 w-16 items-center justify-center rounded-full">
              <CheckCircle2 className="text-primary h-8 w-8" />
            </div>
            <h3
              id="success-title"
              className="text-foreground mb-2 text-xl font-semibold"
            >
              {t`Thank you!`}
            </h3>
            <p className="text-muted-foreground text-sm">
              {t`Your responses have been saved successfully.`}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
