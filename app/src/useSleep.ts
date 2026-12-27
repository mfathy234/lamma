import { useCallback, useState } from "react";
import type { Prefs } from "./prefs";
import { serviceOf, type TabId } from "./services";

const MINUTE = 60_000;

export interface Sound {
  readonly sound: boolean;
  /** When it last made any; 0 is never. */
  readonly heard: number;
}

/**
 * Which tabs may close to free their memory: those of apps the person lets sleep, once they were
 * neither looked at nor heard for a while, so a pause in a call does not end it. They start asleep.
 */
export function useSleep(page: string, now: number, prefs: Pick<Prefs, "sleeps" | "sleepAfter">) {
  const [seen, setSeen] = useState<Readonly<Record<string, number>>>({});
  const [current, setCurrent] = useState(page);
  if (current !== page) {
    // Before anything is drawn, or the tab just left would close at once.
    setSeen({ ...seen, [current]: Date.now() });
    setCurrent(page);
  }
  const { sleeps, sleepAfter } = prefs;
  return useCallback(
    (id: TabId, { sound, heard }: Sound): boolean =>
      sleeps[serviceOf(id)] && id !== page && id !== current && !sound && now - Math.max(seen[id] ?? 0, heard) >= sleepAfter * MINUTE,
    [sleeps, sleepAfter, page, current, now, seen],
  );
}
