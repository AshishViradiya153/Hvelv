import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type MouseEvent,
  type RefObject,
  type SetStateAction,
} from "react";

import type { AsciiCanvasLayout, HoverState, PageTimePoint } from "./types";
import { usePageTimeChartCanvas } from "./usePageTimeChartCanvas";

interface PageTimeChartOptions {
  points: PageTimePoint[];
  chartHeightPx: number;
  animationMs: number;
  fullHeight: boolean;
}

interface PageTimeChart {
  containerRef: RefObject<HTMLDivElement | null>;
  canvasWrapRef: RefObject<HTMLDivElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  hover: HoverState;
  setHover: Dispatch<SetStateAction<HoverState>>;
  chartCardSize: { width: number; height: number };
  handleCanvasMouseMove: (e: MouseEvent<HTMLCanvasElement>) => void;
}

export function usePageTimeChart({
  points,
  chartHeightPx,
  animationMs,
  fullHeight,
}: PageTimeChartOptions): PageTimeChart {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animateIn = true;
  const [hover, setHover] = useState<HoverState>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const animationStartRef = useRef<number | null>(null);
  const hoverAnimStartRef = useRef<number | null>(null);
  const hoverIndexRef = useRef<number | null>(null);
  const lastHoverIndexRef = useRef<number | null>(null);
  const canvasRafIdRef = useRef<number | null>(null);
  const kickCanvasRafRef = useRef<(() => void) | null>(null);
  const [chartCardSize, setChartCardSize] = useState(() => ({
    width: 0,
    height: 0,
  }));
  const [canvasSize, setCanvasSize] = useState(() => ({
    width: 0,
    height: 0,
  }));

  const effectivePoints = points;

  const maxSeconds = useMemo(() => {
    return Math.max(
      1,
      ...effectivePoints.map((effectivePoint) => effectivePoint.seconds),
    );
  }, [effectivePoints]);

  useLayoutEffect(() => {
    const nextIndex = hover?.index ?? null;

    if (nextIndex === null) {
      hoverAnimStartRef.current = null;
      hoverIndexRef.current = null;
      lastHoverIndexRef.current = null;
    } else {
      hoverIndexRef.current = nextIndex;

      if (lastHoverIndexRef.current !== nextIndex) {
        hoverAnimStartRef.current = performance.now();
        lastHoverIndexRef.current = nextIndex;
      }
    }
    kickCanvasRafRef.current?.();
  }, [hover?.index]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const update = () => {
      setChartCardSize({
        width: element.clientWidth,
        height: element.clientHeight,
      });
    };

    update();
    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(element);

    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    const element = canvasWrapRef.current;
    if (!element) return;

    const update = () => {
      setCanvasSize({
        width: element.clientWidth,
        height: element.clientHeight,
      });
    };

    update();
    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(element);

    return () => resizeObserver.disconnect();
  }, [chartHeightPx]);

  const pointsForChart = useMemo(
    () => effectivePoints.slice(0, 24),
    [effectivePoints],
  );

  const xLabelPages = useMemo(() => {
    const numeric = pointsForChart
      .map((p) => {
        const n = parseInt(p.page, 10);
        return Number.isFinite(n) ? n : null;
      })
      .filter((n): n is number => n !== null);

    if (numeric.length !== pointsForChart.length) return null;

    const maxPage = Math.max(...numeric);
    if (maxPage < 10) {
      return new Set<number>(numeric);
    }

    const set = new Set<number>();
    set.add(1);
    set.add(10);
    if (maxPage >= 20) set.add(20);
    else set.add(15);
    return set;
  }, [pointsForChart]);

  const effectiveChartHeightPx = fullHeight
    ? Math.max(1, canvasSize.height || chartHeightPx)
    : chartHeightPx;

  const layout = useMemo<AsciiCanvasLayout>(() => {
    const w = canvasSize.width;
    const h = Math.max(1, canvasSize.height || effectiveChartHeightPx);

    const cellW = 9;
    const cellH = 18;
    const cols = Math.max(40, Math.floor(w / cellW));
    const rows = Math.max(12, Math.floor(h / cellH));

    const padX = 2;
    const padY = 1;
    const yAxisCols = 8;
    const plotX = padX + yAxisCols + 1;
    const plotY = padY + 1;
    const plotW = Math.max(10, cols - plotX - padX);
    const plotH = Math.max(6, rows - plotY - padY - 2);

    const n = Math.max(1, pointsForChart.length);
    const gap = 1;
    const barW = Math.max(1, Math.floor((plotW - gap * (n - 1)) / n));

    return {
      cols,
      rows,
      cellW,
      cellH,
      padX,
      padY,
      plotX,
      plotY,
      plotW,
      plotH,
      barW,
      gap,
    };
  }, [
    canvasSize.height,
    canvasSize.width,
    effectiveChartHeightPx,
    pointsForChart.length,
  ]);

  const getHoverIndexFromPointer = useCallback(
    (xPx: number, yPx: number) => {
      const { cellW, cellH, plotX, plotY, plotW, plotH, barW, gap } = layout;
      const x = Math.floor(xPx / cellW);
      const y = Math.floor(yPx / cellH);

      if (x < plotX || x >= plotX + plotW || y < plotY || y >= plotY + plotH) {
        return null;
      }

      const relX = x - plotX;
      const stride = barW + gap;
      const index = Math.floor(relX / stride);
      if (index < 0 || index >= pointsForChart.length) return null;
      return index;
    },
    [layout, pointsForChart.length],
  );

  usePageTimeChartCanvas({
    canvasRef,
    containerRef,
    animationStartRef,
    hoverAnimStartRef,
    hoverIndexRef,
    canvasRafIdRef,
    kickCanvasRafRef,
    animateIn,
    animationMs,
    effectiveChartHeightPx,
    canvasWidth: canvasSize.width,
    layout,
    maxSeconds,
    pointsForChart,
    xLabelPages,
  });

  const handleCanvasMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvasRect = e.currentTarget.getBoundingClientRect();
      const xInCanvas = e.clientX - canvasRect.left;
      const yInCanvas = e.clientY - canvasRect.top;

      const containerRect = containerRef.current?.getBoundingClientRect();
      const xInContainer = containerRect
        ? e.clientX - containerRect.left
        : xInCanvas;
      const yInContainer = containerRect
        ? e.clientY - containerRect.top
        : yInCanvas;

      const index = getHoverIndexFromPointer(xInCanvas, yInCanvas);
      if (index === null) {
        setHover(null);
        return;
      }
      setHover((prev) => {
        if (prev && prev.index === index) {
          return { ...prev, x: xInContainer, y: yInContainer };
        }
        return { index, x: xInContainer, y: yInContainer };
      });
    },
    [getHoverIndexFromPointer],
  );

  return {
    containerRef,
    canvasWrapRef,
    canvasRef,
    hover,
    setHover,
    chartCardSize,
    handleCanvasMouseMove,
  };
}
