"use client";

import { useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { Eye, EyeOff } from "@hvelv/ui/components/icons";
import { Input } from "@hvelv/ui/components/input";
import { cn } from "@hvelv/ui/lib/utils";

export function PasswordInputField({
  className,
  disabled,
  ref,
  ...props
}: React.ComponentProps<typeof Input>) {
  const { t } = useLingui();
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="relative">
      <Input
        ref={ref}
        type={showPassword ? "text" : "password"}
        disabled={disabled}
        className={cn("pr-10", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setShowPassword((visible) => !visible)}
        disabled={disabled}
        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 transition-colors disabled:pointer-events-none"
        aria-label={showPassword ? t`Hide password` : t`Show password`}
      >
        {showPassword ? (
          <EyeOff className="h-4 w-4" aria-hidden />
        ) : (
          <Eye className="h-4 w-4" aria-hidden />
        )}
      </button>
    </div>
  );
}
