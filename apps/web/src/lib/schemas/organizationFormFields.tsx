"use client";

import type { ReactNode } from "react";
import type { UseFormRegisterReturn } from "react-hook-form";

import { Input } from "@hvelv/ui/components/input";

export const FormField = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string | undefined;
}) => <div className={`space-y-2 ${className}`}>{children}</div>;

export const ErrorMessage = ({ error }: { error?: string | undefined }) =>
  error ? <p className="text-destructive text-xs">{error}</p> : null;

export const UrlInput = ({
  prefix,
  placeholder,
  register,
  id,
}: {
  prefix: string;
  placeholder: string;
  register: UseFormRegisterReturn<"workspaceSlug">;
  id: string;
}) => (
  <div className="flex">
    <div className="bg-muted border-border text-muted-foreground flex items-center rounded-l-md border border-r-0 px-3 py-1.5 text-sm">
      {prefix}
    </div>
    <Input
      id={id}
      placeholder={placeholder}
      {...register}
      className="flex-1 rounded-l-none"
    />
  </div>
);
