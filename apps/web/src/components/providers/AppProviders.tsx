"use client";

import * as React from "react";
import type Uppy from "@uppy/core";

import { KeyboardShortcutProvider } from "@hvelv/ui/hooks/useKeyboardShortcut";

import {
  UppyContext,
  type UploadBody,
  type UploadMeta,
} from "@/hooks/upload/uppyContext";
import type { UiPreferences } from "@/lib/user-preferences/uiPreferences";

import { DateTimePrefsProvider } from "./DateTimePrefsProvider";
import { UiPreferencesProvider } from "./UiPreferencesProvider";
import { UppyProviderWrapper } from "./UppyProviderWrapper";
import { UserPreferencesProvider } from "./UserPreferencesProvider";

type UploadProgressModalProps = {
  uppy: Uppy<UploadMeta, UploadBody>;
  isOpen: boolean;
  onClose: () => void;
};
type ProgressModalComponent = React.ComponentType<UploadProgressModalProps>;

// No module-scope import() at all: Next Turbopack preloads dynamic imports even
// behind React.lazy. The Uppy-backed chunk is fetched only after a real upload.
const loadUploadProgressModal = () =>
  import("@/features/content/components/upload/UploadProgressModal").then(
    (mod): ProgressModalComponent => mod.UploadProgressModal,
  );

function UploadModalHost({ children }: { children: React.ReactNode }) {
  const ctx = React.useContext(UppyContext);
  const [Modal, setModal] = React.useState<ProgressModalComponent | null>(null);
  const uppy = ctx?.uppy;

  React.useEffect(() => {
    if (!uppy) return;
    let cancelled = false;
    void loadUploadProgressModal().then(
      (component) => {
        if (!cancelled) setModal(() => component);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [uppy]);

  return (
    <>
      {children}
      {Modal && uppy ? (
        <Modal
          uppy={uppy}
          isOpen={ctx.isUploadProgressOpen}
          onClose={ctx.closeUploadProgress}
        />
      ) : null}
    </>
  );
}

function PreferenceProviders({ children }: { children: React.ReactNode }) {
  return (
    <UserPreferencesProvider>
      <DateTimePrefsProvider>{children}</DateTimePrefsProvider>
    </UserPreferencesProvider>
  );
}

type AppProvidersProps =
  | {
      children: React.ReactNode;
      mode: "dashboard";
      uiPreferences: UiPreferences;
    }
  | {
      children: React.ReactNode;
      mode: "viewer";
      uiPreferences?: never;
    };

/** Route-specific providers kept out of the root layout so public routes don't load their client graph. */
export function AppProviders(props: AppProvidersProps) {
  const preferences = (
    <PreferenceProviders>{props.children}</PreferenceProviders>
  );

  if (props.mode === "viewer") {
    return <KeyboardShortcutProvider>{preferences}</KeyboardShortcutProvider>;
  }

  // Uppy and the upload-progress modal are dashboard-only; viewer routes
  // (including custom domains) create their own Uppy instance.
  return (
    <UiPreferencesProvider value={props.uiPreferences}>
      <KeyboardShortcutProvider>
        <UppyProviderWrapper>
          <UploadModalHost>{preferences}</UploadModalHost>
        </UppyProviderWrapper>
      </KeyboardShortcutProvider>
    </UiPreferencesProvider>
  );
}
