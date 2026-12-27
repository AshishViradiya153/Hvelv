import * as React from "react";

import {
  getRichTextPlainLength,
  isRichTextEmpty,
} from "@hvelv/shared/lib/richText";

import { normalizeRichTextHtml } from "./normalize";
import {
  insertPillAtCaret,
  promoteTrailingUrlToPill,
  type RichTextPillKind,
} from "./pills";
import {
  createLink,
  focusKeepingSelection,
  queryInlineState,
  queryListState,
  toggleInlineFormat,
  toggleList,
  type InlineFormat,
} from "./richTextCommands";

export type RichTextCommand =
  | "bold"
  | "italic"
  | "strike"
  | "bulletList"
  | "orderedList"
  | "undo"
  | "redo"
  | "link";

export interface RichTextState {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  bulletList: boolean;
  orderedList: boolean;
  canUndo: boolean;
  canRedo: boolean;
  characters: number;
  isEmpty: boolean;
  isOverLimit: boolean;
}

export interface RichTextEditorHandle {
  getHtml(): string;
  setHtml(html: string): void;
  focus(): void;
  clear(): void;
  exec(command: RichTextCommand, payload?: { href?: string | undefined }): void;
  getState(): RichTextState;
}

export interface RichTextEditorProps {
  readonly value: string;
  readonly onChange: (html: string) => void;
  readonly onStateChange?: ((state: RichTextState) => void) | undefined;
  readonly placeholder?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly autoFocus?: boolean | undefined;
  readonly maxLength?: number | undefined;
  readonly id?: string | undefined;
  readonly ariaLabel?: string | undefined;
  readonly className?: string | undefined;
  readonly onSubmitShortcut?: (() => void) | undefined;
  readonly onPasteText?: ((text: string) => boolean) | undefined;
  readonly pillKind?: RichTextPillKind | undefined;
  readonly pillUrlPattern?: RegExp | undefined;
  readonly pillUrlValue?: ((raw: string) => string | null) | undefined;
  readonly editorRef?: React.Ref<RichTextEditorHandle> | undefined;
}

const UNDO_LIMIT = 40;

function captureHtml(element: HTMLElement): string {
  return element.innerHTML;
}

function pushSnapshot(
  undoStack: string[],
  redoStack: string[],
  html: string,
): void {
  undoStack.push(html);
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  redoStack.length = 0;
}

export function RichTextEditor({
  value,
  onChange,
  onStateChange,
  placeholder,
  disabled = false,
  autoFocus = false,
  maxLength,
  id,
  ariaLabel,
  className,
  onSubmitShortcut,
  onPasteText,
  pillKind,
  pillUrlPattern,
  pillUrlValue,
  editorRef,
}: RichTextEditorProps) {
  const elementRef = React.useRef<HTMLDivElement | null>(null);
  const onChangeRef = React.useRef(onChange);
  const onStateChangeRef = React.useRef(onStateChange);
  const syncedRef = React.useRef<string | null>(null);
  const didAutoFocusRef = React.useRef(false);
  const undoStackRef = React.useRef<string[]>([]);
  const redoStackRef = React.useRef<string[]>([]);
  const [isEmpty, setIsEmpty] = React.useState(true);

  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  React.useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  const readState = React.useCallback((): RichTextState => {
    const element = elementRef.current;
    const html = element?.innerHTML ?? "";
    const characters = getRichTextPlainLength(html);
    const fallback: HTMLElement = document.createElement("div");
    const root = element ?? fallback;
    return {
      bold: queryInlineState(root, "strong"),
      italic: queryInlineState(root, "em"),
      strike: queryInlineState(root, "s"),
      bulletList: queryListState(root, "ul"),
      orderedList: queryListState(root, "ol"),
      canUndo: undoStackRef.current.length > 0,
      canRedo: redoStackRef.current.length > 0,
      characters,
      isEmpty: isRichTextEmpty(html),
      isOverLimit: maxLength != null ? characters > maxLength : false,
    };
  }, [maxLength]);

  const publishState = React.useCallback(() => {
    const next = readState();
    setIsEmpty(next.isEmpty);
    onStateChangeRef.current?.(next);
  }, [readState]);

  const emit = React.useCallback(() => {
    const element = elementRef.current;
    if (!element) return;
    const html = normalizeRichTextHtml(element.innerHTML);
    syncedRef.current = html;
    onChangeRef.current(html);
    publishState();
  }, [publishState]);

  React.useEffect(() => {
    const onSelectionChange = () => {
      const element = elementRef.current;
      if (!element) return;
      const selection = document.getSelection();
      if (!selection || selection.rangeCount === 0) return;
      const anchor = selection.getRangeAt(0).commonAncestorContainer;
      if (!element.contains(anchor)) return;
      publishState();
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
    };
  }, [publishState]);

  React.useEffect(() => {
    const element = elementRef.current;
    if (!element) return;

    const next = value || "";
    if (syncedRef.current === next) return;

    syncedRef.current = next;
    element.innerHTML = next;
    publishState();
  }, [value, publishState]);

  React.useLayoutEffect(() => {
    const element = elementRef.current;
    if (!element || !autoFocus || disabled) return;
    if (didAutoFocusRef.current) return;
    didAutoFocusRef.current = true;
    queueMicrotask(() => {
      element.focus();
      placeCaretAtEnd(element);
    });
  }, [autoFocus, disabled]);

  const commit = React.useCallback(
    (mutate: (element: HTMLElement) => void) => {
      const element = elementRef.current;
      if (!element) return;
      pushSnapshot(
        undoStackRef.current,
        redoStackRef.current,
        captureHtml(element),
      );
      mutate(element);
      emit();
    },
    [emit],
  );

  const exec = React.useCallback(
    (command: RichTextCommand, payload?: { href?: string | undefined }) => {
      const element = elementRef.current;
      if (!element || disabled) return;
      focusKeepingSelection(element);

      switch (command) {
        case "bold":
        case "italic":
        case "strike": {
          const map: Record<string, InlineFormat> = {
            bold: "strong",
            italic: "em",
            strike: "s",
          };
          const format = map[command];
          if (!format) return;
          commit((el) => toggleInlineFormat(el, format));
          return;
        }
        case "bulletList":
          commit((el) => toggleList(el, "ul"));
          return;
        case "orderedList":
          commit((el) => toggleList(el, "ol"));
          return;
        case "link": {
          const href = payload?.href ?? "";
          if (!href) return;
          commit((el) => createLink(el, href));
          return;
        }
        case "undo": {
          const past = undoStackRef.current.pop();
          if (past === undefined) return;
          redoStackRef.current.push(captureHtml(element));
          if (redoStackRef.current.length > UNDO_LIMIT) {
            redoStackRef.current.shift();
          }
          element.innerHTML = past;
          syncedRef.current = past;
          emit();
          return;
        }
        case "redo": {
          const future = redoStackRef.current.pop();
          if (future === undefined) return;
          undoStackRef.current.push(captureHtml(element));
          if (undoStackRef.current.length > UNDO_LIMIT) {
            undoStackRef.current.shift();
          }
          element.innerHTML = future;
          syncedRef.current = future;
          emit();
          return;
        }
      }
    },
    [commit, disabled, emit],
  );

  React.useImperativeHandle(
    editorRef,
    () => ({
      getHtml: () => normalizeRichTextHtml(elementRef.current?.innerHTML ?? ""),
      setHtml: (html: string) => {
        const element = elementRef.current;
        if (!element) return;
        element.innerHTML = html;
        emit();
      },
      focus: () => {
        const element = elementRef.current;
        if (!element) return;
        element.focus();
        placeCaretAtEnd(element);
      },
      clear: () => {
        const element = elementRef.current;
        if (!element) return;
        element.innerHTML = "";
        emit();
      },
      exec,
      getState: readState,
    }),
    [emit, exec, readState],
  );

  const handleInput = () => {
    const element = elementRef.current;
    if (element && pillKind && pillUrlPattern && pillUrlValue) {
      promoteTrailingUrlToPill(element, pillKind, pillUrlPattern, pillUrlValue);
    }
    emit();
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    const text = event.clipboardData.getData("text/plain").trim();
    if (!text) return;

    if (onPasteText?.(text)) {
      event.preventDefault();
      return;
    }

    const element = elementRef.current;
    if (!element || !pillKind || !pillUrlValue) return;
    const value = pillUrlValue(text);
    if (!value) return;
    event.preventDefault();
    insertPillAtCaret(element, pillKind, value);
    emit();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      onSubmitShortcut?.();
    }
  };

  return (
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
        onPaste={handlePaste}
        onKeyDown={handleKeyDown}
        onBlur={publishState}
        className={className}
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
  );
}

/** Puts the caret after the last character of the element. */
function placeCaretAtEnd(element: HTMLElement): void {
  const selection = document.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}
