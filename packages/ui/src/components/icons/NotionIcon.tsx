interface IconProps {
  readonly className?: string | undefined;
}

export function NotionIcon({
  className,
  size,
  ...props
}: IconProps & { size?: number | undefined }) {
  return (
    <svg
      width={size ?? 15}
      height={size ?? 15}
      viewBox="0 0 15 15"
      fill="none"
      className={className}
      {...props}
    >
      <g strokeWidth="0"></g>
      <g strokeLinecap="round" strokeLinejoin="round"></g>
      <g>
        <path
          d="M3.26 3.12c.42.34.58.31 1.36.26l7.44-.45c.15 0 .02-.15-.03-.18l-1.23-.9a1.5 1.5 0 0 0-1.16-.33l-7.2.52c-.26.03-.31.16-.2.26zm.44 1.73v7.82q-.02.61.69.55l8.17-.47c.47-.03.52-.32.52-.66V4.32q0-.52-.42-.5l-8.54.5c-.31.03-.42.19-.42.53m8.07.42c.05.24 0 .47-.24.5l-.4.08v5.77q-.5.28-.91.29c-.42 0-.53-.13-.84-.53L6.8 7.34v3.91l.82.19s0 .47-.66.47l-1.81.1c-.05-.1 0-.36.18-.42l.48-.13V6.3l-.66-.05c-.05-.24.08-.58.45-.6l1.94-.13 2.68 4.09V5.98l-.68-.08c-.06-.29.15-.5.42-.53zM1.84 1.33 9.33.78c.91-.08 1.15-.03 1.73.4l2.39 1.67c.4.3.53.37.53.69v9.2c0 .59-.22.93-.95.98l-8.7.53c-.55.02-.81-.06-1.1-.42l-1.76-2.29c-.31-.42-.45-.73-.45-1.1V2.25c0-.47.22-.87.82-.92"
          fill="currentColor"
        ></path>
      </g>
    </svg>
  );
}
