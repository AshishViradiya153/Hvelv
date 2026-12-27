"use client";

import { Button } from "@hvelv/ui/components/button";

function CreateFolderSubmitButton({
  isPending,
  disabled = false,
  createLabel,
  creatingLabel,
  onClick,
}: {
  isPending: boolean;
  disabled?: boolean | undefined;
  createLabel: string;
  creatingLabel: string;
  onClick?: (() => void) | undefined;
}) {
  return (
    <Button
      type={onClick ? "button" : "submit"}
      disabled={isPending || disabled}
      text={isPending ? creatingLabel : createLabel}
      loading={isPending}
      onClick={onClick}
    />
  );
}

export { CreateFolderSubmitButton };
