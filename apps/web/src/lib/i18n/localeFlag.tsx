import Image from "next/image";

import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { Code } from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { getLocaleCountryCode } from "@/lib/i18n/localeCode";

const FLAG_WIDTH = 20;

function getCountryFlagUrl(countryCode: string): string {
  return `https://flag.vercel.app/l/${countryCode.toUpperCase()}.svg`;
}

export function CountryFlagImage({
  countryCode,
  className,
  heightClassName = "h-4",
}: {
  countryCode: string;
  className?: string | undefined;
  heightClassName?: string | undefined;
}) {
  return (
    <span
      data-locale-flag
      className={cn(
        "relative inline-block aspect-5/4 w-auto shrink-0 overflow-hidden rounded-xs ring-1 ring-black/5",
        heightClassName,
        className,
      )}
    >
      <Image
        src={getCountryFlagUrl(countryCode)}
        alt=""
        aria-hidden
        fill
        sizes={`${FLAG_WIDTH}px`}
        className="object-cover"
      />
    </span>
  );
}

export function LocaleFlag({
  locale,
  className,
}: {
  locale: AppLocale;
  className?: string | undefined;
}) {
  if (locale === "pseudo-en") {
    return (
      <Code
        className={cn("text-muted-foreground size-4 shrink-0", className)}
        aria-hidden
      />
    );
  }

  const countryCode = getLocaleCountryCode(locale);
  if (!countryCode) return null;

  return <CountryFlagImage countryCode={countryCode} className={className} />;
}
