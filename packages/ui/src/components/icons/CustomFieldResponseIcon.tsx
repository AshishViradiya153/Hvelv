interface IconProps {
  readonly className?: string | undefined;
}

export function CustomFieldResponseIcon({
  className,
  size,
  ...props
}: IconProps & { size?: number | undefined }) {
  return (
    <svg
      width={size ?? 16}
      height={size ?? 16}
      viewBox="0 0 24 24"
      version="1.1"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
      className={className}
    >
      <title>Custom Field Response</title>
      <rect x="5" y="2" width="14" height="20" rx="2" />
      <path d="M9 2v4h6V2" />
      <line x1="8" y1="9" x2="16" y2="9" />
      <line x1="8" y1="12" x2="16" y2="12" />
      <line x1="8" y1="15" x2="14" y2="15" />
      <circle cx="17" cy="18" r="3" fill="currentColor" opacity="0.1" />
      <path d="M16 18l1.5 1.5 2.5-2.5" strokeWidth="2" />
    </svg>
  );
}
