export function noop() {}

type DomListener = (event: Event) => void;

export function off(
  element: EventTarget,
  events: string | string[],
  callback: DomListener,
): EventTarget {
  for (const event of Array.isArray(events) ? events : [events]) {
    element.removeEventListener(event, callback);
  }
  return element;
}

export function on(
  element: EventTarget,
  events: string | string[],
  callback: DomListener,
): EventTarget {
  for (const event of Array.isArray(events) ? events : [events]) {
    element.addEventListener(event, callback);
  }
  return element;
}

export function toFixedNumber(num: number, digits: number, base = 10) {
  const pow = Math.pow(base, digits);
  return Math.round(num * pow) / pow;
}

export { clamp } from "@hvelv/shared/lib/math";

/** Leading + trailing throttle. */
export function throttle<Args extends unknown[]>(
  fn: (...args: Args) => void,
  wait: number,
): (...args: Args) => void {
  let last = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let lastArgs: Args | undefined;

  return (...args: Args) => {
    const now = Date.now();
    const remaining = wait - (now - last);
    lastArgs = args;

    if (remaining <= 0 || remaining > wait) {
      if (timeout !== undefined) {
        clearTimeout(timeout);
        timeout = undefined;
      }
      last = now;
      fn(...args);
      return;
    }

    if (timeout === undefined) {
      timeout = setTimeout(() => {
        last = Date.now();
        timeout = undefined;
        if (lastArgs) {
          fn(...lastArgs);
        }
      }, remaining);
    }
  };
}
