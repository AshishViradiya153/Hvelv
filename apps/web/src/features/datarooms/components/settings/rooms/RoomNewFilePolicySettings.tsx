"use client";

import { useCallback, useEffect, useState } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { toast } from "sonner";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hvelv/ui/components/card";
import { Label } from "@hvelv/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@hvelv/ui/components/radioGroup";
import { cn } from "@hvelv/ui/lib/utils";

import { getUserPrefs, updateUserPrefs } from "@/lib/actions/userPrefs";

import { useNewContentPolicyChoices } from "../../../shared/rooms/newContentPolicyChoices";
import type { DataroomNewContentPolicy } from "../../../shared/rooms/newContentPolicyTypes";

export function RoomNewFilePolicySettings() {
  const { t } = useLingui();
  const policyChoices = useNewContentPolicyChoices();
  const [value, setValue] = useState<DataroomNewContentPolicy>("AUTO_INCLUDE");
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const wasCancelled = (): boolean => cancelled;
    void (async () => {
      const res = await getUserPrefs();
      if (wasCancelled()) return;
      if (res.success) {
        setValue(res.data.dataroomNewContentPermissionPolicy);
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(
    async (next: DataroomNewContentPolicy) => {
      setSaving(true);
      try {
        const res = await updateUserPrefs({
          dataroomNewContentPermissionPolicy: next,
        });
        if (!res.success) {
          toast.error(res.error);
          return;
        }
        setValue(next);
        toast.success(t`Preference saved`);
      } finally {
        setSaving(false);
      }
    },
    [t],
  );

  return (
    <Card className="gap-0 p-0!">
      <CardHeader className="flex flex-col gap-0 border-b py-2!">
        <CardTitle className="text-base font-medium">
          <Trans>Your default</Trans>
        </CardTitle>
        <CardDescription className="text-xs">
          <Trans>
            When you add a document to a dataroom, links that already use
            per-folder or per-file permissions will apply this rule. If a link
            has its own override, that link always wins over this default.
          </Trans>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 border-b px-6 py-4 last:border-none">
        <RadioGroup
          className="flex flex-col gap-2"
          value={loaded ? value : ""}
          onValueChange={(v) => void save(v as DataroomNewContentPolicy)}
          disabled={!loaded || saving}
          aria-busy={!loaded}
        >
          {policyChoices.map((opt) => {
            const id = `dr-ncp-default-${opt.value}`;
            const selected = loaded && value === opt.value;
            return (
              <div
                key={opt.value}
                className={cn(
                  "flex items-start gap-3 rounded-lg border px-2 py-2",
                  selected
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted/50",
                )}
              >
                <RadioGroupItem value={opt.value} id={id} className="mt-0.5" />
                <Label
                  htmlFor={id}
                  className={cn(
                    "min-w-0 flex-1 space-y-0.5 font-normal",
                    loaded ? "cursor-pointer" : "cursor-default",
                  )}
                >
                  <span className="text-sm font-medium">{opt.title}</span>
                  <p className="text-muted-foreground text-xs">
                    {opt.description}
                  </p>
                </Label>
              </div>
            );
          })}
        </RadioGroup>
      </CardContent>
    </Card>
  );
}
