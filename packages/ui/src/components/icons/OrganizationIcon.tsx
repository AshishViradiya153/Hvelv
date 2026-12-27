interface IconProps {
  readonly className?: string | undefined;
}

export function OrganizationIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden
      style={{ minWidth: 16 }}
    >
      <rect
        x="2"
        y="18.5"
        width="20"
        height="3.5"
        rx="1"
        fill="currentColor"
        opacity={0.35}
      />
      <rect
        x="5"
        y="11.5"
        width="14"
        height="5.5"
        rx="1.5"
        fill="currentColor"
        opacity={0.65}
      />
      <rect x="8" y="4" width="8" height="6.5" rx="2" fill="currentColor" />
    </svg>
  );
}
