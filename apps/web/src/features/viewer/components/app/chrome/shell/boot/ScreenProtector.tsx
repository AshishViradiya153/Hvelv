"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";

import { detectScreenshotShortcut } from "@/features/viewer/components/app/shared/display/screenshotKeyboard";

const COUNT_RESET_MS = 5000;
export function ScreenProtector() {
  const { t } = useLingui();
  const [blocked, setBlocked] = useState(false);
  const [attemptCount, setAttemptCount] = useState(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flagAttempt = useEffectEvent(() => {
    setBlocked(true);
    setAttemptCount((prev) => prev + 1);
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!detectScreenshotShortcut(e)) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      flagAttempt();
    };

    const handleBeforePrint = () => flagAttempt();

    document.addEventListener("keydown", handleKeyDown, { capture: true });
    window.addEventListener("beforeprint", handleBeforePrint);

    return () => {
      document.removeEventListener("keydown", handleKeyDown, { capture: true });
      window.removeEventListener("beforeprint", handleBeforePrint);
    };
  }, []);

  const dismiss = useCallback(() => {
    setBlocked(false);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setAttemptCount(0), COUNT_RESET_MS);
  }, []);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  if (!blocked) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-99998 bg-black/50 backdrop-blur-sm"
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="screen-protector-title"
        className="fixed inset-0 z-99999 flex items-center justify-center p-4"
      >
        <div className="relative w-full max-w-lg overflow-hidden rounded-3xl shadow-2xl">
          <div
            className="absolute inset-0 rounded-3xl bg-cover bg-center bg-no-repeat"
            style={{
              backgroundImage: "url('/banner/1.jpeg')",
            }}
          />
          <div className="relative flex min-h-[500px] flex-col items-center justify-center gap-8 p-10 text-center">
            <div className="absolute inset-0" />

            <div className="relative z-10 flex flex-col items-center gap-8">
              <div className="space-y-3">
                <h3 id="screen-protector-title" className="md:text-3xl!">
                  <Trans>Screenshot Not Allowed</Trans>
                </h3>
                <p className="mx-auto max-w-sm text-base leading-normal">
                  <Trans>
                    Screenshots are disabled for this document to protect
                    sensitive content.
                  </Trans>
                </p>
              </div>
            </div>

            {attemptCount > 1 && (
              <div className="relative z-10 rounded-full px-4 py-1.5 text-sm font-semibold ring-1 drop-shadow-md backdrop-blur-md">
                <Trans>{attemptCount} attempts detected</Trans>
              </div>
            )}

            <div className="relative z-10 mt-4 w-full max-w-xs">
              <Button
                variant="secondary"
                size="lg"
                onClick={dismiss}
                text={t`Continue`}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
