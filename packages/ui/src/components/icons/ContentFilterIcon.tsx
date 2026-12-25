import * as React from "react";

// Tapered bars stay legible at 14–16px.
export function ContentFilterIcon({
  className,
  ...props
}: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      role="img"
      aria-hidden
      fill="currentColor"
      className={className}
      {...props}
    >
      <rect x="3" y="5" width="18" height="3" rx="1.5" />
      <rect x="6" y="10.5" width="12" height="3" rx="1.5" />
      <rect x="9" y="16" width="6" height="3" rx="1.5" />
    </svg>
  );
}
