"use client";

import { HVELV_BOOKING_URL } from "@hvelv/shared/lib/brand";

export function ContactUsLink({
  label,
  className,
}: {
  label: string;
  className?: string | undefined;
}) {
  return (
    <a
      href={HVELV_BOOKING_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {label}
    </a>
  );
}
