"use client";

import { useEffect } from "react";
import { monitorForElements } from "@atlaskit/pragmatic-drag-and-drop/element/adapter";

import { isMoveDragPayload, setMoveDragPayload } from "./contentMoveDnd";

let monitorRegistrationCount = 0;
let monitorCleanup: (() => void) | null = null;

function ensureMoveDragMonitor() {
  if (monitorRegistrationCount === 0) {
    monitorCleanup = monitorForElements({
      canMonitor: ({ source }) => isMoveDragPayload(source.data),
      onDragStart: ({ source }) => {
        if (isMoveDragPayload(source.data)) {
          setMoveDragPayload(source.data);
        }
      },
      onDrop: () => {
        setMoveDragPayload(null);
      },
    });
  }
  monitorRegistrationCount += 1;

  return () => {
    monitorRegistrationCount -= 1;
    if (monitorRegistrationCount === 0 && monitorCleanup) {
      monitorCleanup();
      monitorCleanup = null;
    }
  };
}

export function MoveDragMonitor() {
  useEffect(() => ensureMoveDragMonitor(), []);
  return null;
}
