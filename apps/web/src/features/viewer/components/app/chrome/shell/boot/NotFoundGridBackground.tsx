"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const EASING = 0.08;
const SPOT_RADIUS_PERCENT = 28;
const SPOT_FALLOFF_PERCENT = 12;
const SETTLE_EPSILON = 0.05;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

interface NotFoundGridBackgroundProps {
  target?: { x: number; y: number } | undefined;
}

export function NotFoundGridBackground({
  children,
}: {
  children: React.ReactNode;
}) {
  const [target, setTarget] = useState({ x: 50, y: 50 });

  const onMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setTarget({ x, y });
  }, []);

  const onMouseLeave = useCallback(() => {
    setTarget({ x: 50, y: 50 });
  }, []);

  return (
    <div
      className="bg-background relative flex min-h-svh flex-col items-center justify-center overflow-hidden"
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% 0%, color-mix(in oklch, var(--primary) 18%, transparent), transparent 50%), radial-gradient(ellipse 60% 40% at 80% 80%, color-mix(in oklch, var(--primary) 10%, transparent), transparent 45%), linear-gradient(180deg, var(--background) 0%, var(--muted) 35%, var(--background) 100%)",
        }}
      />
      <NotFoundGrid target={target} />
      {children}
    </div>
  );
}

function NotFoundGrid({ target }: NotFoundGridBackgroundProps) {
  const [position, setPosition] = useState({ x: 50, y: 50 });
  const currentRef = useRef({ x: 50, y: 50 });
  const rafRef = useRef(0);
  const targetRef = useRef(target ?? { x: 50, y: 50 });
  useEffect(() => {
    if (target) targetRef.current = target;
    if (rafRef.current !== 0) return;
    function tick() {
      const t = targetRef.current;
      const current = currentRef.current;
      const nextX = lerp(current.x, t.x, EASING);
      const nextY = lerp(current.y, t.y, EASING);
      // Settle instead of rendering at 60fps forever once close enough.
      if (
        Math.abs(nextX - t.x) < SETTLE_EPSILON &&
        Math.abs(nextY - t.y) < SETTLE_EPSILON
      ) {
        currentRef.current = { x: t.x, y: t.y };
        setPosition({ x: t.x, y: t.y });
        rafRef.current = 0;
        return;
      }
      currentRef.current = { x: nextX, y: nextY };
      setPosition({ x: nextX, y: nextY });
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
  }, [target]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const { x, y } = position;
  const MASK_IMAGE = `radial-gradient(circle at ${x}% ${y}%, white 0%, rgba(255,255,255,0.4) ${SPOT_FALLOFF_PERCENT}%, transparent ${SPOT_RADIUS_PERCENT}%)`;

  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(to right, var(--foreground) 1px, transparent 1px),
            linear-gradient(to bottom, var(--foreground) 1px, transparent 1px)
          `,
          backgroundSize: "64px 64px",
          backgroundPosition: "center center",
          opacity: 0.05,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(to right, var(--foreground) 1px, transparent 1px),
            linear-gradient(to bottom, var(--foreground) 1px, transparent 1px)
          `,
          backgroundSize: "64px 64px",
          backgroundPosition: "center center",
          opacity: 0.14,
          WebkitMaskImage: MASK_IMAGE,
          maskImage: MASK_IMAGE,
          WebkitMaskSize: "100% 100%",
          maskSize: "100% 100%",
          WebkitMaskPosition: "0 0",
          maskPosition: "0 0",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
        }}
      />
    </div>
  );
}
