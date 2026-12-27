/** Every call to Rust goes through here. */
import type { ArabicFont, Font } from "./fonts";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { NotificationRules } from "./prefs";
import type { SiteStyles } from "./sites/css";
import type { Launcher, TabId, TabState } from "./services";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface Placement {
  readonly id: TabId;
  readonly rect: Rect;
  /** Move the keyboard into the page too. */
  readonly focus: boolean;
}
let wanted: Placement | null | undefined;
let placing = false;

/**
 * Shows one web tab at a rectangle, or none. Calls run one at a time and only the newest matters:
 * Rust handles commands in parallel, so a late "hide" could otherwise undo a "show".
 */
export async function placeTab(next: Placement | null): Promise<void> {
  // A resize that overtakes the first placement must not lose its focus.
  const focus = next?.focus || (wanted?.id === next?.id && wanted?.focus) || false;
  wanted = next && { ...next, focus };
  if (placing) return;
  placing = true;
  try {
    while (wanted !== undefined) {
      const now: Placement | null = wanted;
      wanted = undefined;
      await (now ? invoke<void>("show_tab", { ...now }) : invoke<void>("hide_tabs"));
    }
  } finally {
    placing = false;
  }
}

/** Loads the page again, or with `restart` the service from its beginning. */
export const reloadTab = (id: TabId, restart: boolean) => invoke<void>("reload_tab", { id, restart });
export const openTabInBrowser = (id: TabId) => invoke<void>("open_tab_in_browser", { id });
export interface Release {
  readonly version: string;
  /** Plain text. */
  readonly notes: string;
}
export const appVersion = () => invoke<string>("app_version");
export const checkUpdate = () => invoke<Release | null>("check_update");
export const installUpdate = (version: string) => invoke<void>("install_update", { version });
export const launchApp = (id: Launcher) => invoke<void>("launch_app", { id });
export const setCloseToTray = (on: boolean) => invoke<void>("set_close_to_tray", { on });

/** Asks every website for its light or dark look. Sites follow it when their own theme is set to "system". */
export const setTabsDark = (dark: boolean) => invoke<void>("set_tabs_dark", { dark });
/** A tab, and what the person calls it; Windows notifications say that name. */
export interface OpenTab {
  readonly id: TabId;
  readonly name: string;
}
/** One call at a time; of those that come in meanwhile, only the newest is sent. */
function newestWins<T>(send: (value: T) => Promise<void>): (value: T) => Promise<void> {
  let next: { readonly value: T } | undefined;
  let running: Promise<void> | undefined;
  const run = async () => {
    while (next) {
      const { value } = next;
      next = undefined;
      await send(value);
    }
  };
  return (value) => {
    next = { value };
    running ??= run().finally(() => (running = undefined));
    return running;
  };
}

/** Exactly these tabs are open afterwards. */
const sendOpenTabs = newestWins((wanted: { readonly tabs: readonly OpenTab[]; readonly shared: boolean }) =>
  invoke<void>("set_open_tabs", { ...wanted }),
);
export const setOpenTabs = (tabs: readonly OpenTab[], shared: boolean) => sendOpenTabs({ tabs, shared });
/** Signs an account out for good: erases what its website kept on this computer. */
export const forgetAccount = (id: TabId) => invoke<void>("forget_account", { id });
export const showMar3y = (on: boolean, at: readonly [number, number] | null) => invoke<void>("show_mar3y", { on, at });
/** Chosen in the menu of Mar3y's own window. */
export const onHideMar3y = (listener: () => void) => listen("mar3y-hide", listener);
/** One stylesheet per service. A service without one keeps the site's own look. */
const sendSiteStyles = newestWins((look: { readonly styles: SiteStyles; readonly fonts: SiteFonts }) =>
  invoke<void>("set_site_styles", { ...look }),
);
/** Which of our fonts the websites use for each script. */
export interface SiteFonts {
  readonly latin: Font;
  readonly arabic: ArabicFont;
}
export const setSiteStyles = (styles: SiteStyles, fonts: SiteFonts) => sendSiteStyles({ styles, fonts });
export const setNotificationRules = (rules: NotificationRules) => invoke<void>("set_notification_rules", { rules });
/** `null` where Lamma cannot start by itself, as in a development build. */
export const startsWithWindows = () => invoke<boolean | null>("starts_with_windows");
export const setStartsWithWindows = (on: boolean) => invoke<void>("set_starts_with_windows", { on });
export const setSwitcherKey = (on: boolean) => invoke<void>("set_switcher_key", { on });
/** Ctrl+K was pressed inside a website. */
export const onSwitcher = (listener: () => void) => listen("switcher", listener);
/** The app that is capturing the screen, if any. */
export const sharingApp = () => invoke<string | null>("sharing_app");

/** That something arrived, and when. The text never reaches the interface. */
export interface Notified {
  readonly id: TabId;
  readonly at: number;
}
export const onNotified = (listener: (item: Notified) => void) =>
  listen<Notified>("notified", ({ payload }) => listener(payload));
/** The person clicked a Windows notification. */
export const onOpenTab = (listener: (id: TabId) => void) =>
  listen<TabId>("open-tab", ({ payload }) => listener(payload));

/** Subscribes first and then reads the current state, so no change falls in between. */
export async function watchTabs(onChange: (tab: TabState) => void): Promise<() => void> {
  const stop = await listen<TabState>("tab-state", ({ payload }) => onChange(payload));
  try {
    (await invoke<TabState[]>("tab_states")).forEach(onChange);
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

export const appWindow = {
  minimize: () => getCurrentWindow().minimize(),
  toggleMaximize: () => getCurrentWindow().toggleMaximize(),
  close: () => getCurrentWindow().close(),
};
