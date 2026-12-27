"use client";

import * as React from "react";
import { Trans, useLingui } from "@lingui/react/macro";

import { Button } from "@hvelv/ui/components/button";
import { LocateFixed, Minus, Plus } from "@hvelv/ui/components/icons";
import { Spinner } from "@hvelv/ui/components/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { useKeyboardShortcut } from "@hvelv/ui/hooks/useKeyboardShortcut";
import { cn } from "@hvelv/ui/lib/utils";

export function CadDxfCanvas({ fileUrl }: { fileUrl: string }) {
  const { t } = useLingui();
  const hostRef = React.useRef<HTMLDivElement>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [phase, setPhase] = React.useState<string | null>("init");
  const viewerRef = React.useRef<import("dxf-viewer").DxfViewer | null>(null);
  const threeRef = React.useRef<typeof import("three") | null>(null);
  const initialViewRef = React.useRef<{
    center: { x: number; y: number; z: number };
    width: number;
  } | null>(null);

  React.useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl || !fileUrl) return;

    let cancelled = false;
    const wasCancelled = (): boolean => cancelled;
    let viewer: import("dxf-viewer").DxfViewer | null = null;

    void (async () => {
      setLoadError(null);
      setPhase("loading");
      try {
        const [{ DxfViewer }, THREE] = await Promise.all([
          import("dxf-viewer"),
          import("three"),
        ]);
        const canvasHost = hostRef.current;
        if (wasCancelled() || !canvasHost) return;

        threeRef.current = THREE;
        viewer = new DxfViewer(canvasHost, {
          clearColor: new THREE.Color("#0f0f0f"),
          clearAlpha: 1,
          autoResize: true,
          colorCorrection: true,
          sceneOptions: { wireframeMesh: true },
        });

        if (!viewer.HasRenderer()) {
          throw new Error("WebGL is not available in this browser.");
        }

        viewer.Subscribe(
          "message",
          (e: { detail?: { message?: string | undefined } | undefined }) => {
            const msg = e.detail?.message;
            if (msg) {
              console.warn("[cad-viewer]", msg);
            }
          },
        );

        await viewer.Load({
          url: fileUrl,
          fonts: null,
          progressCbk: (p) => {
            if (wasCancelled()) return;
            setPhase((prev) => (prev === p ? prev : p));
          },
        });
        if (wasCancelled()) {
          viewer.Destroy();
          viewer = null;
          return;
        }
        viewerRef.current = viewer;
        try {
          const cam = viewer.GetCamera();
          const width = Math.max(1e-6, cam.right - cam.left);
          const centerX = (cam.left + cam.right) / 2;
          const centerY = (cam.top + cam.bottom) / 2;
          initialViewRef.current = {
            center: { x: centerX, y: centerY, z: cam.position.z },
            width,
          };
        } catch {
          initialViewRef.current = null;
        }
        setPhase(null);
      } catch (e) {
        if (!wasCancelled()) {
          setLoadError(e instanceof Error ? e.message : String(e));
          setPhase(null);
        }
        if (viewer) {
          viewer.Destroy();
          viewer = null;
        }
        viewerRef.current = null;
        initialViewRef.current = null;
      }
    })();

    return () => {
      cancelled = true;
      if (viewer) {
        viewer.Destroy();
        viewer = null;
      }
      viewerRef.current = null;
      threeRef.current = null;
      initialViewRef.current = null;
      hostEl.replaceChildren();
    };
  }, [fileUrl]);

  const canInteract = !phase && !loadError;

  const zoomBy = React.useCallback((factor: number) => {
    const viewer = viewerRef.current;
    const THREE = threeRef.current;
    if (!viewer || !THREE) return;

    const cam = viewer.GetCamera();
    const left = cam.left;
    const right = cam.right;
    const top = cam.top;
    const bottom = cam.bottom;

    const width = Math.max(1e-6, right - left);
    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2;

    const nextWidth = Math.max(1e-6, width * factor);
    viewer.SetView(
      new THREE.Vector3(centerX, centerY, cam.position.z),
      nextWidth,
    );
    viewer.Render();
  }, []);

  const zoomIn = React.useCallback(() => zoomBy(1 / 1.2), [zoomBy]);
  const zoomOut = React.useCallback(() => zoomBy(1.2), [zoomBy]);

  const fitToDrawing = React.useCallback(() => {
    const viewer = viewerRef.current;
    const THREE = threeRef.current;
    if (!viewer) return;
    const initial = initialViewRef.current;
    if (initial && THREE) {
      viewer.SetView(
        new THREE.Vector3(initial.center.x, initial.center.y, initial.center.z),
        initial.width,
      );
      viewer.Render();
      return;
    }

    const bounds = viewer.GetBounds();
    if (!bounds) return;
    viewer.FitView(bounds.minX, bounds.maxX, bounds.minY, bounds.maxY, 24);
    viewer.Render();
  }, []);

  useKeyboardShortcut(["+", "="], () => {
    if (!canInteract) return;
    zoomIn();
  });
  useKeyboardShortcut(["-", "_"], () => {
    if (!canInteract) return;
    zoomOut();
  });
  useKeyboardShortcut(["0"], () => {
    if (!canInteract) return;
    fitToDrawing();
  });

  return (
    <div className="relative flex h-full min-h-[min(40dvh,320px)] w-full flex-1 flex-col overflow-hidden">
      {phase ? (
        <div className="bg-background/90 text-muted-foreground pointer-events-none absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-md px-3 py-1.5 text-xs shadow-sm">
          <Spinner className="size-3.5" />
          {phase === "fetch"
            ? t`Fetching drawing…`
            : phase === "parse"
              ? t`Parsing DXF…`
              : phase === "prepare"
                ? t`Preparing geometry…`
                : phase === "font"
                  ? t`Loading fonts…`
                  : t`Loading…`}
        </div>
      ) : null}
      {loadError ? (
        <div className="bg-background/95 absolute inset-0 z-10 flex items-center justify-center p-6">
          <p className="text-destructive max-w-md text-center text-sm">
            {loadError}
          </p>
        </div>
      ) : null}

      <div className="absolute top-3 right-3 z-20 flex flex-col gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={zoomIn}
              disabled={!canInteract}
              aria-label={t`Zoom in`}
              className={cn(
                "text-foreground shadow-sm",
                !canInteract && "opacity-60",
              )}
              icon={<Plus className="size-4" />}
            />
          </TooltipTrigger>
          <TooltipContent
            side="left"
            align="center"
            sideOffset={8}
            shortcut="+"
          >
            <Trans>Zoom in</Trans>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={zoomOut}
              disabled={!canInteract}
              aria-label={t`Zoom out`}
              className={cn(
                "text-foreground shadow-sm",
                !canInteract && "opacity-60",
              )}
              icon={<Minus className="size-4" />}
            />
          </TooltipTrigger>
          <TooltipContent
            side="left"
            align="center"
            sideOffset={8}
            shortcut="-"
          >
            <Trans>Zoom out</Trans>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={fitToDrawing}
              disabled={!canInteract}
              aria-label={t`Fit to drawing`}
              className={cn(
                "text-foreground shadow-sm",
                !canInteract && "opacity-60",
              )}
              icon={<LocateFixed className="size-4" />}
            />
          </TooltipTrigger>
          <TooltipContent
            side="left"
            align="center"
            sideOffset={8}
            shortcut="0"
          >
            <Trans>Fit to drawing</Trans>
          </TooltipContent>
        </Tooltip>
      </div>

      <div
        ref={hostRef}
        className="relative min-h-0 w-full flex-1 basis-0 overflow-hidden [&_canvas]:block [&_canvas]:h-full [&_canvas]:w-full"
      />
    </div>
  );
}
