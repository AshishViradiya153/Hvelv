import Image from "next/image";
import Link from "next/link";

import { cn } from "@hvelv/ui/lib/utils";

const PRODUCT_ICON_SRC = "/brand-64x64.png";

interface LogoProps {
  readonly href?: string | undefined;
  readonly size?: "sm" | "md" | "lg" | "xl" | undefined;
  readonly className?: string | undefined;
  readonly asLink?: boolean | undefined;
  readonly absolute?: boolean | undefined;
}

const sizeClasses: Record<NonNullable<LogoProps["size"]>, string> = {
  sm: "text-lg",
  md: "text-2xl",
  lg: "text-3xl",
  xl: "text-4xl",
};

const iconSizePx: Record<NonNullable<LogoProps["size"]>, number> = {
  sm: 20,
  md: 24,
  lg: 28,
  xl: 36,
};

function Logo({
  href,
  size = "md",
  className,
  asLink = !!href,
  absolute = false,
}: LogoProps) {
  const iconPx = iconSizePx[size];

  const logoContent = (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-lg font-bold",
        sizeClasses[size],
        className,
      )}
    >
      <Image
        src={PRODUCT_ICON_SRC}
        alt=""
        aria-hidden
        width={iconPx}
        height={iconPx}
        className="shrink-0 object-contain dark:invert"
      />
      <span>Hvelv</span>
    </span>
  );

  const wrapperClassName = cn(
    "flex items-center justify-center",
    absolute && "absolute top-2 left-1/2 -translate-x-1/2",
  );

  if (asLink && href) {
    return (
      <Link href={href} className={wrapperClassName}>
        {logoContent}
      </Link>
    );
  }

  return <div className={wrapperClassName}>{logoContent}</div>;
}

export { Logo };
export type { LogoProps };
