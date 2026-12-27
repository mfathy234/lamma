import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

const subscribeMotion = (change: () => void) => {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener("change", change);
  return () => media?.removeEventListener("change", change);
};

export const useReducedMotion = (): boolean =>
  useSyncExternalStore(subscribeMotion, () => window.matchMedia?.(QUERY).matches ?? false);

const inUse = () => !document.hidden && document.hasFocus();

/**
 * Whether the element is on screen in the window being used, so nothing moves in the background.
 * `loose` is for a window that is seen without ever being the one in use.
 */
export function useOnScreen(element: RefObject<HTMLElement | null>, loose = false): boolean {
  const [seen, setSeen] = useState(true);
  const [shown, setShown] = useState(inUse);

  useEffect(() => {
    const change = () => setShown(inUse());
    change();
    document.addEventListener("visibilitychange", change);
    window.addEventListener("focus", change);
    window.addEventListener("blur", change);
    const node = element.current;
    let observer: IntersectionObserver | undefined;
    if (node && typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver((entries) => setSeen(entries.at(-1)?.isIntersecting ?? true));
      observer.observe(node);
    }
    return () => {
      document.removeEventListener("visibilitychange", change);
      window.removeEventListener("focus", change);
      window.removeEventListener("blur", change);
      observer?.disconnect();
    };
  }, [element]);

  return seen && (shown || (loose && !document.hidden));
}
