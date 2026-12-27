"use client";

import type React from "react";

function IconBase({
  children,
  className = "h-4 w-4",
}: {
  children: React.ReactNode;
  className?: string | undefined;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

export function ActionIconAll({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M12 2l1.4 4.2L18 8l-4.6 1.8L12 14l-1.4-4.2L6 8l4.6-1.8L12 2z" />
      <path d="M19 13l.8 2.4L22 16l-2.2.6L19 19l-.8-2.4L16 16l2.2-.6L19 13z" />
    </IconBase>
  );
}

export function ActionIconCreated({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </IconBase>
  );
}

export function ActionIconUpdated({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M20 7v5h-5" />
      <path d="M4 17v-5h5" />
      <path d="M20 12a8 8 0 0 0-14.5-4.5L4 9" />
      <path d="M4 12a8 8 0 0 0 14.5 4.5L20 15" />
    </IconBase>
  );
}

export function ActionIconDeleted({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M4 7h16" />
      <path d="M10 11v7" />
      <path d="M14 11v7" />
      <path d="M6 7l1 14h10l1-14" />
      <path d="M9 7V4h6v3" />
    </IconBase>
  );
}

export function ActionIconActivated({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.2l2.4 2.4 4.6-5" />
    </IconBase>
  );
}

export function ActionIconDeactivated({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 16l8-8" />
    </IconBase>
  );
}

export function ObjectIconAll({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M21 12l-9 5-9-5" />
      <path d="M21 16l-9 5-9-5" />
    </IconBase>
  );
}

export function ObjectIconLink({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M10 13a5 5 0 0 1 0-7l1.5-1.5a5 5 0 0 1 7 7L17.8 13" />
      <path d="M14 11a5 5 0 0 1 0 7L12.5 19.5a5 5 0 0 1-7-7L6.2 11" />
    </IconBase>
  );
}

export function ObjectIconDocument({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M7 3h7l3 3v15H7V3z" />
      <path d="M14 3v3h3" />
      <path d="M9 10h6" />
      <path d="M9 14h6" />
      <path d="M9 18h4" />
    </IconBase>
  );
}

export function ObjectIconFolder({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M3 7h7l2 2h9v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
    </IconBase>
  );
}

export function ObjectIconDataroom({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M4 21V7l8-4 8 4v14" />
      <path d="M9 21v-6h6v6" />
      <path d="M8 10h.01" />
      <path d="M12 10h.01" />
      <path d="M16 10h.01" />
    </IconBase>
  );
}

export function ObjectIconQA({
  className,
}: {
  className?: string | undefined;
}) {
  return (
    <IconBase className={className}>
      <path d="M4 4h16v12H7l-3 3V4z" />
      <path d="M9.5 9a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4" />
      <path d="M12 15h.01" />
    </IconBase>
  );
}

export function UiIconCopy({ className }: { className?: string | undefined }) {
  return (
    <IconBase className={className}>
      <path d="M9 9h10v10H9V9z" />
      <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
    </IconBase>
  );
}
