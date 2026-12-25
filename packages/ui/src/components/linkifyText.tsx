import * as React from "react";
import { LinkItEmail, LinkItUrl } from "react-linkify-it";

interface LinkifyTextProps {
  readonly children: React.ReactNode;
  readonly className?: string | undefined;
}

function LinkifyText({ children, className }: LinkifyTextProps) {
  const containerRef = React.useRef<HTMLSpanElement>(null);
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const link = target.closest("a");
      if (link && link.href) {
        if (
          link.href.startsWith("http://") ||
          link.href.startsWith("https://") ||
          link.href.startsWith("mailto:")
        ) {
          event.preventDefault();
          event.stopPropagation();
          window.open(link.href, "_blank", "noopener,noreferrer");
        }
      }
    };

    container.addEventListener("click", handleClick);
    return () => {
      container.removeEventListener("click", handleClick);
    };
  }, []);

  return (
    <span ref={containerRef} className={className}>
      <LinkItUrl className="text-primary hover:text-primary/80 underline">
        <LinkItEmail className="text-primary hover:text-primary/80 underline">
          {children}
        </LinkItEmail>
      </LinkItUrl>
    </span>
  );
}

export { LinkifyText };
export type { LinkifyTextProps };
