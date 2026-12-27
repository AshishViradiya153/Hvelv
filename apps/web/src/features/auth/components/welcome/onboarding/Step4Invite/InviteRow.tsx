"use client";

import { Button } from "@hvelv/ui/components/button";
import { Check, X } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";

import { DropdownSelect } from "@/components/common/forms/DropdownSelect";

import { useMessages } from "../hooks/useMessages";
import type { InviteMember } from "./useInviteForm";

export function InviteRow({
  invite,
  onUpdate,
  onRemove,
  messages,
}: {
  invite: InviteMember;
  onUpdate: (id: string, updates: Partial<InviteMember>) => void;
  onRemove: (id: string) => void;
  messages: ReturnType<typeof useMessages>;
}) {
  return (
    <div className="flex items-start gap-2">
      <div className="flex flex-1 gap-2">
        <div className="flex-1">
          <Input
            type="email"
            placeholder={messages.emailPlaceholder}
            value={invite.email}
            onChange={(e) => {
              onUpdate(invite.id, {
                email: e.target.value,
                status: "pending",
                error: undefined,
              });
            }}
            disabled={invite.status === "sending" || invite.status === "sent"}
            className={invite.status === "error" ? "border-destructive" : ""}
          />
        </div>
        <DropdownSelect
          value={invite.role}
          placeholder={messages.selectRole}
          triggerClassName="w-[120px]"
          onValueChange={(value) => {
            if (value === "member" || value === "admin") {
              onUpdate(invite.id, { role: value });
            }
          }}
          disabled={invite.status === "sending" || invite.status === "sent"}
          options={[
            { value: "member", label: messages.roleMember },
            { value: "admin", label: messages.roleAdmin },
          ]}
        />
        {invite.status === "sent" && (
          <div className="text-primary flex items-center gap-2 px-3 text-sm">
            <Check className="h-4 w-4" />
            <span>{messages.sent}</span>
          </div>
        )}
        {invite.status !== "sent" && (
          <Button
            tooltip={messages.removeInvitee}
            onClick={() => onRemove(invite.id)}
            variant="ghost"
            size="sm"
            disabled={invite.status === "sending"}
            icon={<X className="h-4 w-4" />}
          />
        )}
      </div>
    </div>
  );
}
