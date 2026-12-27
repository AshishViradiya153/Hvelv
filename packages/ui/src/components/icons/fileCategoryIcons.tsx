import type { ComponentType, ReactNode, SVGProps } from "react";

export type FileTypeIconProps = SVGProps<SVGSVGElement> & {
  size?: number | undefined;
};
export type FileTypeIconComponent = ComponentType<FileTypeIconProps>;

function FileTypeIcon({
  size = 16,
  className,
  children,
  ...props
}: FileTypeIconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

export const SheetFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <rect
      x="4"
      y="3"
      width="16"
      height="18"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M4 9h16M4 15h16M10 3v18M15 3v18"
      stroke="currentColor"
      strokeWidth="1.5"
    />
  </FileTypeIcon>
);

/** Word processor document */
const DOC_BODY_PATH =
  "M8 3h8l4 4v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z";

export const DocsFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <path
      d={DOC_BODY_PATH}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M16 3v4h4M8 11h8M8 15h6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </FileTypeIcon>
);

export const SlidesFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <rect
      x="3"
      y="5"
      width="18"
      height="12"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M8 9h8M8 12h5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M12 17v2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </FileTypeIcon>
);

export const CadFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <path
      d="M5 19V8l7-5 7 5v11"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M9 19v-6h6v6M12 8v3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <circle cx="12" cy="8" r="1" fill="currentColor" />
  </FileTypeIcon>
);

export const ImageFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <rect
      x="3"
      y="5"
      width="18"
      height="14"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <circle cx="9" cy="10" r="1.5" fill="currentColor" />
    <path
      d="M3 16l5-4 4 3 3-2 6 5"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </FileTypeIcon>
);

export const ZipFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <path
      d={DOC_BODY_PATH}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M16 3v4h4M12 8v2M12 12v2M12 16v2"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </FileTypeIcon>
);

export const VideoFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <rect
      x="3"
      y="6"
      width="18"
      height="12"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path d="M10 10l5 2-5 2V10z" fill="currentColor" />
  </FileTypeIcon>
);

export const AudioFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <path
      d="M10 8v8l6-4-6-4z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M6 10v4M8 9v6M18 11v2M20 10.5v3"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </FileTypeIcon>
);

export const MapFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <path
      d="M12 21s-6-4.35-6-10a6 6 0 1 1 12 0c0 5.65-6 10-6 10z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="11" r="2" fill="currentColor" />
  </FileTypeIcon>
);

export const EmailFileIcon: FileTypeIconComponent = (props) => (
  <FileTypeIcon {...props}>
    <rect
      x="3"
      y="6"
      width="18"
      height="12"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M3 8l9 6 9-6"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </FileTypeIcon>
);
