"use client";

import * as React from "react";

import { cn } from "../lib/utils";

export interface CardStackProps {
  readonly currentIndex: number;
  readonly totalCards: number;
  readonly children: React.ReactNode;
  readonly className?: string | undefined;
  readonly cardClassName?: string | undefined;
  readonly stackSize?: number | undefined;
}

const CARD_STACK_OFFSET = 12;
const CARD_SCALE_FACTOR = 0.96;

export function CardStack({
  currentIndex,
  totalCards,
  children,
  className,
  cardClassName,
  stackSize = 3,
}: CardStackProps) {
  void totalCards;
  const visibleCards = React.useMemo(() => {
    const cards: number[] = [];
    for (let i = 0; i < stackSize; i++) {
      const index = currentIndex - i;
      if (index >= 0) {
        cards.unshift(index);
      }
    }
    return cards;
  }, [currentIndex, stackSize]);

  return (
    <div
      className={cn(
        "relative flex h-full w-full items-center justify-center",
        className,
      )}
    >
      {visibleCards.map((cardIndex, stackPosition) => {
        const isActive = cardIndex === currentIndex;
        const zIndex = stackSize - stackPosition;
        const offset = stackPosition * CARD_STACK_OFFSET;
        const scale = Math.pow(CARD_SCALE_FACTOR, stackPosition);
        const opacity = isActive ? 1 : Math.max(0.3, 0.7 - stackPosition * 0.2);

        return (
          <div
            key={cardIndex}
            className={cn(
              "absolute flex items-center justify-center",
              cardClassName,
            )}
            style={{
              zIndex,
              pointerEvents: isActive ? "auto" : "none",
              transform: `translateY(${offset}px) scale(${scale})`,
              opacity,
              transformStyle: "preserve-3d",
            }}
          >
            {isActive && (
              <div key={`content-${cardIndex}`} className="h-full w-full">
                {children}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
