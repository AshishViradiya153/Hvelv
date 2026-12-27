"use client";

import * as React from "react";

import {
  createEmptyUppyContext,
  UppyContext,
  type UppyContextValue,
} from "@/hooks/upload/uppyContext";

import { ActivateUppyContext } from "./ActivateUppyContext";

type Children = { children: React.ReactNode };

function ContextBridge({
  onContext,
}: {
  onContext: (context: UppyContextValue) => void;
}) {
  const context = React.useContext(UppyContext);
  const previous = React.useRef<UppyContextValue | undefined>(undefined);

  React.useLayoutEffect(() => {
    if (context && context !== previous.current) {
      previous.current = context;
      onContext(context);
    }
  });

  return null;
}

function UppyCore({ children }: Children) {
  const [Shell, setShell] =
    React.useState<React.ComponentType<Children> | null>(null);
  const [liveContext, setLiveContext] = React.useState<UppyContextValue | null>(
    null,
  );
  const pendingOpen = React.useRef(false);
  const isActiveRef = React.useRef(false);

  const activate = React.useCallback(() => {
    if (isActiveRef.current) return;
    isActiveRef.current = true;
    void import("./UppyProviderWithCSS")
      .then((mod) => setShell(() => mod.UppyProviderWithCSS))
      .catch(() => {
        isActiveRef.current = false;
      });
  }, []);

  React.useEffect(() => {
    if (liveContext && pendingOpen.current) {
      pendingOpen.current = false;
      liveContext.openUploadModal();
    }
  }, [liveContext]);

  const stubContext = React.useMemo<UppyContextValue>(
    () => ({
      ...createEmptyUppyContext(),
      openUploadModal: () => {
        pendingOpen.current = true;
        activate();
      },
    }),
    [activate],
  );

  const contextValue = liveContext ?? stubContext;

  return (
    <ActivateUppyContext.Provider value={activate}>
      {Shell ? (
        <Shell>
          <ContextBridge onContext={setLiveContext} />
        </Shell>
      ) : null}
      <UppyContext.Provider value={contextValue}>
        {children}
      </UppyContext.Provider>
    </ActivateUppyContext.Provider>
  );
}

export function UppyProviderWrapper({ children }: Children) {
  return <UppyCore>{children}</UppyCore>;
}
