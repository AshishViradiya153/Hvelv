import * as React from "react";

interface UserIconProps extends React.SVGProps<SVGSVGElement> {
  readonly size?: number | undefined;
}

export function UserIcon({ size = 32, className, ...props }: UserIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-hidden
      className={className}
      {...props}
    >
      <circle cx="12" cy="12" r="11" />
      <circle cx="12" cy="9.5" r="3.5" />
      <path d="M5.5 19.5c0-3.04 2.91-5.5 6.5-5.5s6.5 2.46 6.5 5.5" />
    </svg>
  );
}
