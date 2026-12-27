import { useCallback, useEffect, useRef, useState } from "react";
import { reloadTab, setOpenTabs, watchTabs, type OpenTab } from "./bridge";
import { newTab, replaceTab, type TabId, type TabState } from "./services";
import type { Sound } from "./useSleep";

/** After this long the page is shown as it is, instead of our loading screen. */
export const SLOW_AFTER = 8000;

export type TabStatus = "opening" | "reloading" | "slow" | "open" | "failed" | "asleep";

const without = (ids: readonly TabId[], id: TabId) => ids.filter((other) => other !== id);

interface Choices {
  /** All websites in one engine. */
  readonly shared: boolean;
  /** Tabs without a website: Lamma shows their mail itself. */
  readonly ours: readonly TabId[];
  readonly rests: (id: TabId, sound: Sound) => boolean;
}

export function useTabs(open: readonly OpenTab[], { shared, ours, rests }: Choices) {
  const [tabs, setTabs] = useState<readonly TabState[]>([]);
  const [slow, setSlow] = useState<readonly TabId[]>([]);
  const [loadedOnce, setLoadedOnce] = useState<readonly TabId[]>([]);
  const [heard, setHeard] = useState<Readonly<Partial<Record<TabId, number>>>>({});
  const playing = useRef(new Set<TabId>());
  const [broken, setBroken] = useState(false);
  const timers = useRef(new Map<TabId, ReturnType<typeof setTimeout>>());

  const watchSlow = useCallback((id: TabId) => {
    clearTimeout(timers.current.get(id));
    timers.current.set(id, setTimeout(() => setSlow((ids) => [...without(ids, id), id]), SLOW_AFTER));
  }, []);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let disposed = false;
    const pending = timers.current;
    const change = (next: TabState) => {
      if (disposed) return;
      setTabs((all) => replaceTab(all, next));
      if (next.sound) playing.current.add(next.id);
      else if (playing.current.delete(next.id)) setHeard((all) => ({ ...all, [next.id]: Date.now() }));
      if (next.page === "opening") {
        if (!pending.has(next.id)) watchSlow(next.id);
        return;
      }
      clearTimeout(pending.get(next.id));
      pending.delete(next.id);
      setSlow((ids) => without(ids, next.id));
      if (next.page === "open") setLoadedOnce((ids) => [...without(ids, next.id), next.id]);
    };
    watchTabs(change).then(
      (unlisten) => (disposed ? unlisten() : (stop = unlisten)),
      (error: unknown) => {
        console.error("could not follow the web tabs", error);
        if (!disposed) setBroken(true);
      },
    );
    return () => {
      disposed = true;
      stop?.();
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, [watchSlow]);

  const soundOf = (id: TabId): Sound => ({ sound: tabs.find((tab) => tab.id === id)?.sound ?? false, heard: heard[id] ?? 0 });
  const asleep = open.filter(({ id }) => !ours.includes(id) && rests(id, soundOf(id))).map(({ id }) => id);
  // Starts the clock for a tab that was just switched on.
  const key = open.filter(({ id }) => !asleep.includes(id)).map(({ id }) => id).join(" ");
  const sites = open.filter(({ id }) => !asleep.includes(id) && !ours.includes(id)).map(({ id }) => id).join(" ");
  const before = useRef<readonly string[]>([]);
  useEffect(() => {
    const ids = key.split(" ").filter(Boolean) as TabId[];
    const fresh = ids.filter((id) => !before.current.includes(id));
    before.current = ids;
    fresh.forEach(watchSlow);
    setSlow((all) => all.filter((id) => !fresh.includes(id)));
    setLoadedOnce((all) => all.filter((id) => !fresh.includes(id)));
  }, [key, watchSlow]);
  useEffect(() => {
    const wanted = sites.split(" ");
    setOpenTabs(open.filter(({ id }) => wanted.includes(id)), shared).catch((error: unknown) => {
      console.error("could not open the web tabs", error);
      setBroken(true);
    });
  }, [open, sites, shared]);

  const status = (tab: TabState): TabStatus => {
    if (asleep.includes(tab.id)) return "asleep";
    if (tab.page !== "opening") return tab.page;
    if (slow.includes(tab.id)) return "slow";
    return loadedOnce.includes(tab.id) ? "reloading" : "opening";
  };

  const reload = useCallback((id: TabId, restart: boolean) => {
    // Rust stays silent when the page was loading already, so the wait starts again here.
    watchSlow(id);
    setSlow((ids) => without(ids, id));
    return reloadTab(id, restart);
  }, [watchSlow]);

  const known = open.map(({ id }) => tabs.find((tab) => tab.id === id) ?? newTab(id));
  return { tabs: known.map((tab) => ({ ...tab, status: status(tab) })), broken, reload };
}

export type TabView = ReturnType<typeof useTabs>["tabs"][number];
