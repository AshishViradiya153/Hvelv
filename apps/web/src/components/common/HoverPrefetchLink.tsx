"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

type Props = ComponentProps<typeof Link>;

export function HoverPrefetchLink({
  onMouseEnter,
  onFocus,
  prefetch,
  ...props
}: Props) {
  const [active, setActive] = useState(false);

  return (
    <Link
      {...props}
      prefetch={active ? (prefetch ?? null) : false}
      onMouseEnter={(event) => {
        setActive(true);
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        setActive(true);
        onFocus?.(event);
      }}
    />
  );
}
