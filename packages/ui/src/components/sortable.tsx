"use client";

import * as React from "react";
import {
  closestCenter,
  closestCorners,
  DndContext,
  DragOverlay,
  defaultDropAnimationSideEffects as dropSideEffects,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DndContextProps,
  type DragEndEvent,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
  type DragStartEvent,
  type DropAnimation,
  type ScreenReaderInstructions,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  restrictToHorizontalAxis,
  restrictToParentElement,
  restrictToVerticalAxis,
} from "@dnd-kit/modifiers";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
  type SortableContextProps,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Slot as SlotPrimitive } from "radix-ui";
import * as ReactDOM from "react-dom";

import { useComposedRefs } from "../lib/composeRefs";
import { stripUndefined } from "../lib/stripUndefined";
import { cn } from "../lib/utils";

const orientationConfig = {
  vertical: {
    modifiers: [restrictToVerticalAxis, restrictToParentElement],
    strategy: verticalListSortingStrategy,
    collisionDetection: closestCenter,
  },
  horizontal: {
    modifiers: [restrictToHorizontalAxis, restrictToParentElement],
    strategy: horizontalListSortingStrategy,
    collisionDetection: closestCenter,
  },
  mixed: {
    modifiers: [restrictToParentElement],
    strategy: undefined,
    collisionDetection: closestCorners,
  },
};

const ROOT_NAME = "Sortable";
const CONTENT_NAME = "SortableContent";
const ITEM_NAME = "SortableItem";
const ITEM_HANDLE_NAME = "SortableItemHandle";
const OVERLAY_NAME = "SortableOverlay";

interface SortableRootContextValue<T> {
  id: string;
  items: UniqueIdentifier[];
  modifiers: DndContextProps["modifiers"];
  strategy: SortableContextProps["strategy"];
  activeId: UniqueIdentifier | null;
  activeWidth: number | null;
  orientation: "vertical" | "horizontal" | "mixed";
  getItemValue: (item: T) => UniqueIdentifier;
  flatCursor: boolean;
  preserveSourceOnDrag: boolean;
}

const SortableRootContext =
  React.createContext<SortableRootContextValue<unknown> | null>(null);

function useSortableContext(consumerName: string) {
  const context = React.useContext(SortableRootContext);
  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``);
  }
  return context;
}

interface ItemValueGetter<T> {
  getItemValue: (item: T) => UniqueIdentifier;
}

type SortableRootProps<T> = DndContextProps &
  (T extends object ? ItemValueGetter<T> : Partial<ItemValueGetter<T>>) & {
    value: T[];
    onValueChange?: ((items: T[]) => void) | undefined;
    onMove?:
      | ((
          event: DragEndEvent & { activeIndex: number; overIndex: number },
        ) => void)
      | undefined;
    strategy?: SortableContextProps["strategy"] | undefined;
    orientation?: "vertical" | "horizontal" | "mixed" | undefined;
    flatCursor?: boolean | undefined;
    mouseActivationDistance?: number | undefined;
    preserveSourceOnDrag?: boolean | undefined;
  };

function useSortableSensors(mouseActivationDistance?: number) {
  const mouseOptions = mouseActivationDistance
    ? { activationConstraint: { distance: mouseActivationDistance } }
    : undefined;

  return useSensors(
    useSensor(MouseSensor, mouseOptions),
    useSensor(TouchSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
}

function sortableIndexOf(current: unknown): number {
  if (
    typeof current !== "object" ||
    current === null ||
    !("sortable" in current)
  ) {
    return 0;
  }
  const sortable: unknown = current.sortable;
  if (
    typeof sortable !== "object" ||
    sortable === null ||
    !("index" in sortable)
  ) {
    return 0;
  }
  const index: unknown = sortable.index;
  return typeof index === "number" ? index : 0;
}

function SortableRoot<T>(props: SortableRootProps<T>) {
  const {
    value,
    onValueChange,
    collisionDetection,
    modifiers,
    strategy,
    onMove,
    orientation = "vertical",
    flatCursor = false,
    mouseActivationDistance,
    preserveSourceOnDrag = false,
    getItemValue: getItemValueProp,
    accessibility,
    // dnd-kit declares these with method syntax; they never use `this`.
    /* eslint-disable @typescript-eslint/unbound-method */
    onDragStart: onDragStartProp,
    onDragEnd: onDragEndProp,
    onDragCancel: onDragCancelProp,
    /* eslint-enable @typescript-eslint/unbound-method */
    sensors: sensorsProp,
    ...sortableProps
  } = props;

  const id = React.useId();
  const [activeId, setActiveId] = React.useState<UniqueIdentifier | null>(null);
  const [activeWidth, setActiveWidth] = React.useState<number | null>(null);

  const defaultSensors = useSortableSensors(mouseActivationDistance);
  const sensors = sensorsProp ?? defaultSensors;
  const config = React.useMemo(
    () => orientationConfig[orientation],
    [orientation],
  );

  const getItemValue = React.useCallback(
    (item: T): UniqueIdentifier => {
      if (typeof item === "object" && !getItemValueProp) {
        throw new Error("getItemValue is required when using array of objects");
      }
      return getItemValueProp
        ? getItemValueProp(item)
        : (item as UniqueIdentifier);
    },
    [getItemValueProp],
  );

  const items = React.useMemo(() => {
    return value.map((item) => getItemValue(item));
  }, [value, getItemValue]);

  const onDragStart = React.useCallback(
    (event: DragStartEvent) => {
      onDragStartProp?.(event);

      if (event.activatorEvent.defaultPrevented) return;

      setActiveId(event.active.id);
      const initial = event.active.rect.current.initial;
      setActiveWidth(initial ? initial.width : null);
    },
    [onDragStartProp],
  );

  const onDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      onDragEndProp?.(event);

      if (event.activatorEvent.defaultPrevented) return;

      const { active, over } = event;
      if (over && active.id !== over.id) {
        const activeIndex = value.findIndex(
          (item) => getItemValue(item) === active.id,
        );
        const overIndex = value.findIndex(
          (item) => getItemValue(item) === over.id,
        );

        if (onMove) {
          onMove({ ...event, activeIndex, overIndex });
        } else {
          onValueChange?.(arrayMove(value, activeIndex, overIndex));
        }
      }
      setActiveId(null);
      setActiveWidth(null);
    },
    [value, onValueChange, onMove, getItemValue, onDragEndProp],
  );

  const onDragCancel = React.useCallback(
    (event: DragEndEvent) => {
      onDragCancelProp?.(event);

      if (event.activatorEvent.defaultPrevented) return;

      setActiveId(null);
      setActiveWidth(null);
    },
    [onDragCancelProp],
  );

  const announcements: Announcements = React.useMemo(
    () => ({
      onDragStart({ active }) {
        const activeValue = active.id.toString();
        return `Grabbed sortable item "${activeValue}". Current position is ${sortableIndexOf(active.data.current) + 1} of ${value.length}. Use arrow keys to move, space to drop.`;
      },
      onDragOver({ active, over }) {
        if (over) {
          const overIndex = sortableIndexOf(over.data.current);
          const activeIndex = sortableIndexOf(active.data.current);
          const moveDirection = overIndex > activeIndex ? "down" : "up";
          const activeValue = active.id.toString();
          return `Sortable item "${activeValue}" moved ${moveDirection} to position ${overIndex + 1} of ${value.length}.`;
        }
        return "Sortable item is no longer over a droppable area. Press escape to cancel.";
      },
      onDragEnd({ active, over }) {
        const activeValue = active.id.toString();
        if (over) {
          const overIndex = sortableIndexOf(over.data.current);
          return `Sortable item "${activeValue}" dropped at position ${overIndex + 1} of ${value.length}.`;
        }
        return `Sortable item "${activeValue}" dropped. No changes were made.`;
      },
      onDragCancel({ active }) {
        const activeIndex = sortableIndexOf(active.data.current);
        const activeValue = active.id.toString();
        return `Sorting cancelled. Sortable item "${activeValue}" returned to position ${activeIndex + 1} of ${value.length}.`;
      },
      onDragMove({ active, over }) {
        if (over) {
          const overIndex = sortableIndexOf(over.data.current);
          const activeIndex = sortableIndexOf(active.data.current);
          const moveDirection = overIndex > activeIndex ? "down" : "up";
          const activeValue = active.id.toString();
          return `Sortable item "${activeValue}" is moving ${moveDirection} to position ${overIndex + 1} of ${value.length}.`;
        }
        return "Sortable item is no longer over a droppable area. Press escape to cancel.";
      },
    }),
    [value],
  );

  const screenReaderInstructions: ScreenReaderInstructions = React.useMemo(
    () => ({
      draggable: `
        To pick up a sortable item, press space or enter.
        While dragging, use the ${orientation === "vertical" ? "up and down" : orientation === "horizontal" ? "left and right" : "arrow"} keys to move the item.
        Press space or enter again to drop the item in its new position, or press escape to cancel.
      `,
    }),
    [orientation],
  );

  const contextValue = React.useMemo(
    () => ({
      id,
      items,
      modifiers: modifiers ?? config.modifiers,
      strategy: strategy ?? config.strategy,
      activeId,
      activeWidth,
      orientation,
      getItemValue,
      flatCursor,
      preserveSourceOnDrag,
    }),
    [
      id,
      items,
      modifiers,
      strategy,
      config.modifiers,
      config.strategy,
      activeId,
      activeWidth,
      orientation,
      getItemValue,
      flatCursor,
      preserveSourceOnDrag,
    ],
  );

  const resolvedModifiers = modifiers ?? config.modifiers;

  return (
    <SortableRootContext.Provider
      value={contextValue as SortableRootContextValue<unknown>}
    >
      <DndContext
        collisionDetection={collisionDetection ?? config.collisionDetection}
        modifiers={resolvedModifiers}
        sensors={sensors}
        {...stripUndefined(sortableProps)}
        id={id}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          announcements,
          screenReaderInstructions,
          ...accessibility,
        }}
      />
    </SortableRootContext.Provider>
  );
}

const SortableContentContext = React.createContext<boolean>(false);

interface SortableContentProps extends React.ComponentProps<"div"> {
  readonly strategy?: SortableContextProps["strategy"] | undefined;
  readonly children: React.ReactNode;
  readonly asChild?: boolean | undefined;
  readonly withoutSlot?: boolean | undefined;
}

function SortableContent(props: SortableContentProps) {
  const {
    strategy: strategyProp,
    asChild,
    withoutSlot,
    children,
    ref,
    ...contentProps
  } = props;

  const context = useSortableContext(CONTENT_NAME);

  const ContentPrimitive = asChild ? SlotPrimitive.Slot : "div";
  const resolvedStrategy = strategyProp ?? context.strategy;

  return (
    <SortableContentContext.Provider value={true}>
      <SortableContext
        items={context.items}
        {...(resolvedStrategy !== undefined
          ? { strategy: resolvedStrategy }
          : {})}
      >
        {withoutSlot ? (
          children
        ) : (
          <ContentPrimitive
            data-slot="sortable-content"
            {...contentProps}
            ref={ref}
          >
            {children}
          </ContentPrimitive>
        )}
      </SortableContext>
    </SortableContentContext.Provider>
  );
}

interface SortableItemContextValue {
  id: string;
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners | undefined;
  setActivatorNodeRef: (node: HTMLElement | null) => void;
  isDragging?: boolean | undefined;
  disabled?: boolean | undefined;
}

const SortableItemContext =
  React.createContext<SortableItemContextValue | null>(null);

function useSortableItemContext(consumerName: string) {
  const context = React.useContext(SortableItemContext);
  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ITEM_NAME}\``);
  }
  return context;
}

interface SortableItemProps extends React.ComponentProps<"div"> {
  readonly value: UniqueIdentifier;
  readonly asHandle?: boolean | undefined;
  readonly asChild?: boolean | undefined;
  readonly disabled?: boolean | undefined;
}

function SortableItem(props: SortableItemProps) {
  const {
    value,
    style,
    asHandle,
    asChild,
    disabled,
    className,
    ref,
    ...itemProps
  } = props;

  const inSortableContent = React.useContext(SortableContentContext);
  const inSortableOverlay = React.useContext(SortableOverlayContext);

  if (!inSortableContent && !inSortableOverlay) {
    throw new Error(
      `\`${ITEM_NAME}\` must be used within \`${CONTENT_NAME}\` or \`${OVERLAY_NAME}\``,
    );
  }

  if (value === "") {
    throw new Error(`\`${ITEM_NAME}\` value cannot be an empty string`);
  }

  const context = useSortableContext(ITEM_NAME);
  const id = React.useId();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
    active,
  } = useSortable({
    id: value,
    ...(disabled !== undefined ? { disabled } : {}),
  });
  const isDropTarget = Boolean(
    isOver && active && active.id !== value && !disabled,
  );
  const activeIndex = active ? context.items.indexOf(active.id) : -1;
  const myIndex = context.items.indexOf(value);
  const insertBefore =
    activeIndex < 0 || myIndex < 0 ? true : activeIndex > myIndex;

  const composedRef = useComposedRefs(ref, (node) => {
    if (disabled) return;
    setNodeRef(node);
    if (asHandle) setActivatorNodeRef(node);
  });

  const composedStyle = React.useMemo<React.CSSProperties>(() => {
    return {
      transform: CSS.Translate.toString(transform),
      transition,
      ...style,
    };
  }, [transform, transition, style]);

  const itemContext = React.useMemo<SortableItemContextValue>(
    () => ({
      id,
      attributes,
      listeners,
      setActivatorNodeRef,
      isDragging,
      disabled,
    }),
    [id, attributes, listeners, setActivatorNodeRef, isDragging, disabled],
  );

  const ItemPrimitive = asChild ? SlotPrimitive.Slot : "div";

  return (
    <SortableItemContext.Provider value={itemContext}>
      <ItemPrimitive
        id={id}
        data-disabled={disabled}
        data-dragging={isDragging ? "" : undefined}
        data-drop-target={isDropTarget ? "" : undefined}
        data-slot="sortable-item"
        {...itemProps}
        {...(asHandle && !disabled ? attributes : {})}
        {...(asHandle && !disabled ? listeners : {})}
        ref={composedRef}
        style={composedStyle}
        className={cn(
          "focus-visible:ring-ring focus-visible:ring-1 focus-visible:ring-offset-1 focus-visible:outline-hidden",
          "transition-[background-color,box-shadow,opacity] duration-150",
          {
            "touch-none select-none": asHandle,
            "cursor-default": context.flatCursor,
            "data-dragging:cursor-grabbing": !context.flatCursor,
            "cursor-grab": !isDragging && asHandle && !context.flatCursor,
            "opacity-30": isDragging && !context.preserveSourceOnDrag,
            "shadow-[inset_0_2px_0_0_var(--primary)]":
              isDropTarget &&
              insertBefore &&
              context.orientation !== "horizontal",
            "shadow-[inset_0_-2px_0_0_var(--primary)]":
              isDropTarget &&
              !insertBefore &&
              context.orientation !== "horizontal",
            "shadow-[inset_2px_0_0_0_var(--primary)]":
              isDropTarget &&
              insertBefore &&
              context.orientation === "horizontal",
            "shadow-[inset_-2px_0_0_0_var(--primary)]":
              isDropTarget &&
              !insertBefore &&
              context.orientation === "horizontal",
            "pointer-events-none opacity-50": disabled,
          },
          className,
        )}
      />
    </SortableItemContext.Provider>
  );
}

interface SortableItemHandleProps extends React.ComponentProps<"button"> {
  readonly asChild?: boolean | undefined;
}

function SortableItemHandle(props: SortableItemHandleProps) {
  const { asChild, disabled, className, ref, ...itemHandleProps } = props;

  const context = useSortableContext(ITEM_HANDLE_NAME);
  const itemContext = useSortableItemContext(ITEM_HANDLE_NAME);

  const isDisabled = disabled ?? itemContext.disabled;

  const composedRef = useComposedRefs(ref, (node) => {
    if (isDisabled) return;
    itemContext.setActivatorNodeRef(node);
  });

  const HandlePrimitive = asChild ? SlotPrimitive.Slot : "button";

  return (
    <HandlePrimitive
      type="button"
      aria-controls={itemContext.id}
      data-disabled={isDisabled}
      data-dragging={itemContext.isDragging ? "" : undefined}
      data-slot="sortable-item-handle"
      {...itemHandleProps}
      {...(isDisabled ? {} : itemContext.attributes)}
      {...(isDisabled ? {} : itemContext.listeners)}
      ref={composedRef}
      className={cn(
        "select-none disabled:pointer-events-none disabled:opacity-50",
        context.flatCursor
          ? "cursor-default"
          : "cursor-grab data-dragging:cursor-grabbing",
        className,
      )}
      disabled={isDisabled}
    />
  );
}

const SortableOverlayContext = React.createContext(false);

const dropAnimation: DropAnimation = {
  sideEffects: dropSideEffects({
    styles: {
      active: {
        opacity: "0.4",
      },
    },
  }),
};

interface SortableOverlayProps extends Omit<
  React.ComponentProps<typeof DragOverlay>,
  "children"
> {
  readonly container?: Element | DocumentFragment | null | undefined;
  readonly children?:
    | ((params: { value: UniqueIdentifier }) => React.ReactNode)
    | React.ReactNode
    | undefined;
}

function SortableOverlay(props: SortableOverlayProps) {
  const {
    container: containerProp,
    children,
    style,
    className,
    ...overlayProps
  } = props;

  const context = useSortableContext(OVERLAY_NAME);

  const mounted = React.useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const container =
    containerProp ?? (mounted ? globalThis.document.body : null);

  const overlayStyle = React.useMemo<React.CSSProperties>(() => {
    if (!context.activeWidth) return { ...(style ?? {}) };
    return {
      width: context.activeWidth,
      maxWidth: "calc(100vw - 2rem)",
      ...(style ?? {}),
    };
  }, [context.activeWidth, style]);

  if (!container) return null;

  const overlayModifiers: React.ComponentProps<
    typeof DragOverlay
  >["modifiers"] = context.modifiers;

  return ReactDOM.createPortal(
    <DragOverlay
      dropAnimation={dropAnimation}
      {...(overlayModifiers !== undefined
        ? { modifiers: overlayModifiers }
        : {})}
      className={cn(!context.flatCursor && "cursor-grabbing", className)}
      style={overlayStyle}
      {...overlayProps}
    >
      <SortableOverlayContext.Provider value={true}>
        {context.activeId
          ? typeof children === "function"
            ? children({ value: context.activeId })
            : children
          : null}
      </SortableOverlayContext.Provider>
    </DragOverlay>,
    container,
  );
}

export {
  SortableContent as Content,
  SortableItem as Item,
  SortableOverlay as Overlay,
  SortableRoot as Root,
  SortableRoot as Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
};
