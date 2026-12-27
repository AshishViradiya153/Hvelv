"use client";

import type { BillingCurrency } from "@hvelv/stripe/catalog";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@hvelv/ui/components/segmentedControl";

const CURRENCIES: BillingCurrency[] = ["usd", "eur"];

interface BillingCurrencyToggleProps {
  currency: BillingCurrency;
  onChange?: ((currency: BillingCurrency) => void) | undefined;
  disabled?: boolean | undefined;
}

export function BillingCurrencyToggle({
  currency,
  onChange,
  disabled = false,
}: BillingCurrencyToggleProps) {
  return (
    <SegmentedControl
      type="single"
      value={currency}
      onValueChange={(value) => {
        if (value === "usd" || value === "eur") onChange?.(value);
      }}
      disabled={disabled}
    >
      {CURRENCIES.map((code) => (
        <SegmentedControlItem
          key={code}
          value={code}
          className="min-w-12 uppercase"
        >
          {code}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
