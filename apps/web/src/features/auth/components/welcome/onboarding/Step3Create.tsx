"use client";

import { useCallback, useState } from "react";

import { Button } from "@hvelv/ui/components/button";
import { Input } from "@hvelv/ui/components/input";

import { useActiveOrganizationId } from "@/features/auth/hooks/useSessionContext";
import { useActiveOrganization } from "@/features/organization";
import { createRoom } from "@/lib/actions/room";

import { useMessages } from "./hooks/useMessages";
import { StepError } from "./StepError";
import { SuccessCard } from "./SuccessCard";

interface Step3CreateProps {
  onComplete: (dataroomId: string) => void;
  onSkip: () => void;
}

export function Step3Create({ onComplete, onSkip }: Step3CreateProps) {
  const messages = useMessages();
  const { activeOrganization } = useActiveOrganization();
  const { data: sessionOrganizationId } = useActiveOrganizationId();
  const organizationId =
    sessionOrganizationId ?? activeOrganization?.id ?? undefined;
  const [dataroomName, setDataroomName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdDataroomId, setCreatedDataroomId] = useState<string | null>(
    null,
  );

  const handleCreateDataroom = useCallback(async () => {
    if (!dataroomName.trim()) {
      setError(messages.dataroomNameRequired);
      return;
    }

    if (!organizationId) {
      setError(messages.organizationNotFound);
      return;
    }

    setIsCreating(true);
    setError(null);

    try {
      const result = await createRoom({
        name: dataroomName.trim(),
        organizationId,
      });

      if (result.success) {
        setCreatedDataroomId(result.data.id);
      } else {
        setError(result.error || messages.failedCreateDataroom);
        setIsCreating(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : messages.failedCreateDataroom,
      );
      setIsCreating(false);
    }
  }, [dataroomName, organizationId, messages]);

  const handleSubmit = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleCreateDataroom();
  };

  if (createdDataroomId) {
    return (
      <SuccessCard
        title={messages.dataroomCreatedTitle}
        description={messages.dataroomCreatedDescription(dataroomName)}
        action={
          <div>
            <Button
              autoFocus
              onClick={() => onComplete(createdDataroomId)}
              text={messages.continue}
            />
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-foreground text-3xl font-semibold">
          {messages.createFirstDataroomTitle}
        </h1>
        <p className="text-muted-foreground text-sm">
          {messages.createFirstRoomDescription}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="space-y-4">
          <div className="space-y-2">
            <label
              htmlFor="dataroom-name"
              className="text-foreground text-sm font-medium"
            >
              {messages.dataroomNameLabel}
            </label>
            <Input
              id="dataroom-name"
              value={dataroomName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                setDataroomName(e.target.value);
                setError(null);
              }}
              placeholder={messages.dataroomNamePlaceholder}
              maxLength={255}
              disabled={isCreating}
              className="w-full"
              autoFocus
            />
            <p className="text-muted-foreground text-xs">
              {messages.dataroomNameHint}
            </p>
          </div>

          {error ? <StepError message={error} /> : null}
        </div>

        <div className="flex justify-center gap-3">
          <div>
            <Button
              type="button"
              onClick={onSkip}
              variant="ghost"
              className="text-muted-foreground"
              text={messages.skipForNow}
            />
          </div>
          <div>
            <Button
              type="submit"
              loading={isCreating}
              disabled={isCreating || !dataroomName.trim()}
              text={isCreating ? messages.creating : messages.createDataroom}
            />
          </div>
        </div>
      </form>
    </div>
  );
}
