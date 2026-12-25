import * as React from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";

import { cn } from "../utils";
import {
  insertPillAtCaret,
  promoteTrailingUrlToPill,
  readPillPlainText,
  readPillValues,
  type RichTextPillKind,
} from "./pills";

interface PillActions {
  onRemove: () => void;
  onUnlink: () => void;
}

export interface PillEditorProps<
  TReadAs extends "values" | "plainText" = "values",
> {
  readonly values: string[];
  readonly onChange: (
    value: TReadAs extends "plainText" ? string : string[],
  ) => void;
  readonly parsePending: (text: string) => string[];
  readonly renderPill: (
    value: string,
    actions: PillActions,
  ) => React.ReactElement;
  readonly kind: RichTextPillKind;
  readonly placeholder?: string | undefined;
  readonly label?: React.ReactNode | undefined;
  readonly hint?: React.ReactNode | undefined;
  readonly id?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly className?: string | undefined;
  readonly ariaLabel?: string | undefined;
  readonly urlPattern?: RegExp | undefined;
  readonly urlValue?: ((raw: string) => string | null) | undefined;
  readonly readAs?: TReadAs | undefined;
  readonly editorRef?: React.Ref<PillEditorHandle> | undefined;
}

export interface PillEditorHandle {
  commitPending(): void;
  focus(): void;
}

const WRAPPER_CLASS = "mx-0.5 inline align-baseline";

export function PillEditor<TReadAs extends "values" | "plainText" = "values">({
  values,
  onChange,
  parsePending,
  renderPill,
  kind,
  placeholder,
  label,
  hint,
  id,
  disabled = false,
  autoFocus = false,
  className,
  ariaLabel,
  urlPattern,
  urlValue,
  readAs: readAsProp,
  editorRef,
}: PillEditorProps<TReadAs>) {
  const readAs: "values" | "plainText" = readAsProp ?? "values";
  const elementRef = React.useRef<HTMLDivElement | null>(null);
  const onChangeRef = React.useRef(onChange);
  const parsePendingRef = React.useRef(parsePending);
  const renderPillRef = React.useRef(renderPill);
  const rootsRef = React.useRef(new Map<HTMLElement, Root>());
  const unmountTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const didAutoFocusRef = React.useRef(false);
  const [isEmpty, setIsEmpty] = React.useState(true);

  React.useEffect(() => {
    onChangeRef.current = onChange;
    parsePendingRef.current = parsePending;
    renderPillRef.current = renderPill;
  }, [onChange, parsePending, renderPill]);

  React.useEffect(() => {
    if (unmountTimerRef.current !== null) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }
    const roots = rootsRef.current;
    return () => {
      // StrictMode replays cleanup; defer so the replay keeps live roots.
      unmountTimerRef.current = setTimeout(() => {
        for (const root of roots.values()) root.unmount();
        roots.clear();
        unmountTimerRef.current = null;
      }, 0);
    };
  }, []);

  const emit = React.useCallback(() => {
    const element = elementRef.current;
    if (!element) return;
    const html = element.innerHTML;
    const next = readPillValues(html, kind);
    setIsEmpty(next.length === 0 && element.textContent.trim() === "");
    if (readAs === "plainText") {
      (onChangeRef.current as (value: string) => void)(
        readPillPlainText(html, kind),
      );
      return;
    }
    (onChangeRef.current as (value: string[]) => void)(next);
  }, [kind, readAs]);

  const makeWrapper = React.useCallback(
    (value: string): HTMLElement => {
      const wrapper = document.createElement("span");
      wrapper.setAttribute("data-pill", kind);
      wrapper.setAttribute("data-value", value);
      wrapper.setAttribute("contenteditable", "false");
      wrapper.className = WRAPPER_CLASS;
      return wrapper;
    },
    [kind],
  );

  const mountPill = React.useCallback(
    (value: string, wrapper: HTMLElement): void => {
      const container = document.createElement("span");
      const root = createRoot(container);

      const remove = () => {
        wrapper.remove();
        root.unmount();
        rootsRef.current.delete(wrapper);
        emit();
      };
      const unlink = () => {
        wrapper.replaceWith(document.createTextNode(value));
        root.unmount();
        rootsRef.current.delete(wrapper);
        emit();
      };

      flushSync(() => {
        root.render(
          renderPillRef.current(value, { onRemove: remove, onUnlink: unlink }),
        );
      });
      wrapper.appendChild(container);
      rootsRef.current.set(wrapper, root);
    },
    [emit],
  );

  const insertValues = React.useCallback(
    (newValues: string[]) => {
      const element = elementRef.current;
      if (!element) return;
      const existing = new Set(readPillValues(element.innerHTML, kind));
      const toInsert = newValues.filter((value) => !existing.has(value));
      if (toInsert.length === 0) return;
      for (const value of toInsert) {
        const wrapper = makeWrapper(value);
        mountPill(value, wrapper);
        insertPillAtCaret(element, kind, value, wrapper);
      }
      emit();
    },
    [emit, kind, makeWrapper, mountPill],
  );

  const commitPending = React.useCallback(() => {
    const element = elementRef.current;
    if (!element) return;

    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let last: Text | null = null;
    while (walker.nextNode()) {
      last = walker.currentNode as Text;
    }
    if (!last) return;

    const text = last.data.trim();
    if (!text) return;
    const parsed = parsePendingRef.current(text);
    if (parsed.length === 0) return;

    const range = document.createRange();
    range.setStart(last, last.data.length - text.length);
    range.setEnd(last, last.data.length);
    range.deleteContents();

    const fragment = document.createDocumentFragment();
    for (const value of parsed) {
      const wrapper = makeWrapper(value);
      mountPill(value, wrapper);
      fragment.appendChild(wrapper);
      fragment.appendChild(document.createTextNode(" "));
    }
    range.insertNode(fragment);

    const after = document.createRange();
    after.selectNodeContents(element);
    after.collapse(false);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(after);

    emit();
  }, [emit, makeWrapper, mountPill]);

  React.useImperativeHandle(
    editorRef,
    () => ({
      commitPending,
      focus: () => elementRef.current?.focus(),
    }),
    [commitPending],
  );

  const readSyncState = React.useEffectEvent(() => ({
    kind,
    makeWrapper,
    mountPill,
    emit,
  }));

  React.useEffect(() => {
    if (readAs !== "values") return;
    const { kind, makeWrapper, mountPill, emit } = readSyncState();
    const element = elementRef.current;
    if (!element) return;
    const current = readPillValues(element.innerHTML, kind);
    if (
      current.length === values.length &&
      current.every((value, index) => value === values[index])
    ) {
      return;
    }
    for (const root of rootsRef.current.values()) root.unmount();
    rootsRef.current.clear();
    element.innerHTML = "";
    for (const value of values) {
      const wrapper = makeWrapper(value);
      mountPill(value, wrapper);
      element.appendChild(wrapper);
      element.appendChild(document.createTextNode(" "));
    }
    emit();
  }, [values, readAs]);

  React.useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element || !autoFocus || disabled) return;
    if (didAutoFocusRef.current) return;
    didAutoFocusRef.current = true;
    queueMicrotask(() => element.focus());
  }, [autoFocus, disabled]);

  const handleInput = () => {
    const element = elementRef.current;
    if (element && urlPattern && urlValue) {
      promoteTrailingUrlToPill(element, kind, urlPattern, urlValue);
    }
    emit();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitPending();
    }
  };

  const handleBlur = () => {
    commitPending();
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const text = event.clipboardData.getData("text/plain").trim();
    if (!text) return;
    const parsed = parsePendingRef.current(text);
    if (parsed.length === 0) return;
    event.preventDefault();
    insertValues(parsed);
  };

  return (
    <div className={cn("space-y-2", className)}>
      {label ? (
        <label
          htmlFor={id}
          className="text-foreground block text-sm font-medium"
        >
          {label}
        </label>
      ) : null}

      <div
        className={cn(
          "border-input bg-background focus-within:border-ring focus-within:ring-ring/50 overflow-hidden rounded-md border shadow-xs focus-within:ring-[1px]",
          disabled && "opacity-50",
        )}
      >
        <div className="relative">
          <div
            ref={elementRef}
            id={id}
            contentEditable={!disabled}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={ariaLabel}
            aria-disabled={disabled || undefined}
            onInput={handleInput}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
            onPaste={handlePaste}
            className="max-h-[200px] min-h-[56px] overflow-y-auto px-3 py-2 text-sm outline-none"
          />
          {placeholder && isEmpty ? (
            <span
              aria-hidden
              className="text-muted-foreground pointer-events-none absolute top-2 left-3 text-sm"
            >
              {placeholder}
            </span>
          ) : null}
        </div>
      </div>

      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
    </div>
  );
}
