/** Appearance and behaviour choices, kept on this computer. */
import { ARABIC_FONTS, FONTS, arabicBefore, type ArabicFont, type Font } from "./fonts";
import { LAUNCHERS, MOST_ACCOUNTS, WEB_TABS, isTabId, tabId, type Launcher, type TabId, type WebTab } from "./services";

export const THEMES = ["lantern", "first-light", "night-orbit", "paper-fold", "paper", "slate-paper", "cherry", "volt",
  "aurora", "graphite", "clay", "dusk", "glacier", "cobalt"] as const;
export const MODES = ["system", "light", "dark"] as const;
export const LANGUAGES = ["en", "ar"] as const;

/** App icons: the makers' logos, our own drawings, or letters. */
export const ICON_SETS = ["original", "round", "soft", "quiet", "tint", "ours", "line", "solid", "initials", "letters"] as const;
export type IconSet = (typeof ICON_SETS)[number];

/** Each is a pair for Latin and Arabic; see tokens.css, and style.rs for the websites. */

/** How a website looks: like Lamma, in one theme of its own, or as its makers drew it. */
export const SITE_LOOKS = ["match", "original", ...THEMES] as const;
export type SiteLook = (typeof SITE_LOOKS)[number];

/** How a website is arranged: its own way, or as close to ours as it allows. */
export const SITE_LAYOUTS = ["original", "ours"] as const;
export type SiteLayout = (typeof SITE_LAYOUTS)[number];

/** One of the person's accounts at a service. Number 1 always exists. */
export interface Account {
  readonly n: number;
  /** What the person calls it, or empty. */
  readonly name: string;
}

/** Where Mar3y lives: loose on the screen, or inside our window. */
export const MAR3Y_PLACES = ["screen", "window"] as const;

export interface AppRule {
  /** Off means nothing at all from this app. */
  readonly on: boolean;
  /** Off keeps its notifications inside Lamma. */
  readonly windows: boolean;
  /** Snoozed until then, in milliseconds since 1970. */
  readonly until: number | null;
}

/** A time of day that repeats, in minutes after midnight. It may pass midnight. */
export interface QuietHours {
  readonly on: boolean;
  readonly from: number;
  readonly to: number;
}
const DAY = 24 * 60;

export const SLEEP_AFTER = [5, 15, 30, 60, 120] as const;

/** Sent to Rust as it is; see `Rules` in notify.rs. */
export interface NotificationRules {
  readonly on: boolean;
  readonly showText: boolean;
  readonly pauseWhileSharing: boolean;
  /** Milliseconds since 1970. */
  readonly pausedUntil: number | null;
  readonly quietHours: QuietHours;
  readonly apps: Readonly<Record<WebTab, AppRule>>;
}

/** "Until I turn it back on". */
export const FOREVER = Number.MAX_SAFE_INTEGER;

/** Everything in the dock that can be moved. */
export type DockId = TabId | Launcher;

export interface Prefs {
  /** Whether the welcome steps are behind us. Until then no website opens. */
  readonly welcomed: boolean;
  readonly theme: (typeof THEMES)[number];
  readonly mode: (typeof MODES)[number];
  readonly icons: IconSet;
  /** Of the apps in the dock, in pixels. */
  readonly iconSize: number;
  readonly font: Font;
  readonly arabicFont: ArabicFont;
  readonly language: (typeof LANGUAGES)[number];
  readonly mar3y: boolean;
  readonly mar3yPlace: (typeof MAR3Y_PLACES)[number];
  readonly sidebar: boolean;
  readonly closeToTray: boolean;
  /** Solid surfaces instead of glass. */
  readonly solid: boolean;
  /** All websites in one browser engine: far less memory, but with sign-ins of its own. */
  readonly sharedEngine: boolean;
  /** Which apps close when they are not used for a while. */
  readonly sleeps: Readonly<Record<WebTab, boolean>>;
  /** Minutes. */
  readonly sleepAfter: number;
  /** Ctrl+K opens our switcher inside websites too. */
  readonly switcherInSites: boolean;
  /** Look for a newer Lamma; installing always waits for the person. */
  readonly autoUpdate: boolean;
  /** Which apps have a tab. */
  readonly apps: Readonly<Record<WebTab, boolean>>;
  readonly accounts: Readonly<Record<WebTab, readonly Account[]>>;
  /** The order the person dragged the dock into. What is missing here keeps its usual place. */
  readonly order: readonly DockId[];
  readonly looks: Readonly<Record<WebTab, SiteLook>>;
  readonly layouts: Readonly<Record<WebTab, SiteLayout>>;
  readonly notifications: NotificationRules;
}

function perTab<T>(make: (id: WebTab) => T): Readonly<Record<WebTab, T>> {
  return Object.fromEntries(WEB_TABS.map((id) => [id, make(id)])) as Record<WebTab, T>;
}

/** The other mail services wait in Settings: every open tab costs memory. */
const OFF_AT_FIRST: readonly WebTab[] = ["outlook-work", "yahoo", "icloud", "proton"];

export const DEFAULT_PREFS: Prefs = {
  welcomed: false,
  theme: "lantern",
  mode: "dark",
  icons: "original",
  iconSize: 36,
  font: "geist",
  arabicFont: "readex-pro",
  language: "en",
  mar3y: true,
  mar3yPlace: "screen",
  sidebar: true,
  closeToTray: true,
  solid: false,
  sharedEngine: true,
  sleeps: perTab(() => false),
  sleepAfter: 30,
  switcherInSites: true,
  autoUpdate: true,
  apps: perTab((id) => !OFF_AT_FIRST.includes(id)),
  accounts: perTab(() => [{ n: 1, name: "" }]),
  order: [],
  looks: perTab(() => "match"),
  layouts: perTab(() => "original"),
  notifications: {
    on: true,
    showText: true,
    pauseWhileSharing: true,
    pausedUntil: null,
    quietHours: { on: false, from: 22 * 60, to: 7 * 60 },
    apps: perTab(() => ({ on: true, windows: true, until: null })),
  },
};

const KEY = "centralchat.prefs";
/** Raised when a new default look should reach everyone once. 2: Lantern. */
const LOOK = 2;
/** Raised when an app should appear for everyone once. 1: Telegram. */
const OFFER = 1;

const oneOf = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;
const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

type Loose = Readonly<Record<string, unknown>>;
const loose = (value: unknown): Loose => (value && typeof value === "object" ? (value as Loose) : {});

const time = (value: unknown): number | null => (Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : null);
const minuteOfDay = (value: unknown, fallback: number): number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < DAY ? (value as number) : fallback;

function parseRules(value: unknown): NotificationRules {
  const saved = loose(value);
  const apps = loose(saved.apps);
  const fallback = DEFAULT_PREFS.notifications;
  const hours = loose(saved.quietHours);
  return {
    on: flag(saved.on, fallback.on),
    showText: flag(saved.showText, fallback.showText),
    pauseWhileSharing: flag(saved.pauseWhileSharing, fallback.pauseWhileSharing),
    pausedUntil: time(saved.pausedUntil),
    quietHours: {
      on: flag(hours.on, fallback.quietHours.on),
      from: minuteOfDay(hours.from, fallback.quietHours.from),
      to: minuteOfDay(hours.to, fallback.quietHours.to),
    },
    apps: perTab((id) => {
      const app = loose(apps[id]);
      return { on: flag(app.on, true), windows: flag(app.windows, true), until: time(app.until) };
    }),
  };
}

export const LONGEST_NAME = 24;

function parseAccounts(value: unknown): readonly Account[] {
  const saved = Array.isArray(value) ? value.map(loose) : [];
  const name = (item: Loose | undefined) => (typeof item?.name === "string" ? item.name.slice(0, LONGEST_NAME) : "");
  return Array.from({ length: MOST_ACCOUNTS }, (_, i) => i + 1)
    .filter((n) => n === 1 || saved.some((item) => item.n === n))
    .map((n) => ({ n, name: name(saved.find((item) => item.n === n)) }));
}

/** `ids` in the person's order; one they never moved follows its usual neighbour. */
export function arrange<T extends DockId>(ids: readonly T[], order: readonly DockId[]): readonly T[] {
  const placed = order.flatMap((id) => ids.filter((other) => other === id));
  return ids.reduce<readonly T[]>((all, id, index) => {
    if (all.includes(id)) return all;
    const before = ids.slice(0, index).findLast((other) => all.includes(other));
    return all.toSpliced(before === undefined ? 0 : all.indexOf(before) + 1, 0, id);
  }, placed);
}

export const ICON_SIZE = { least: 24, most: 64, step: 2 } as const;
const parseIconSize = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.round(Math.min(ICON_SIZE.most, Math.max(ICON_SIZE.least, value)))
    : DEFAULT_PREFS.iconSize;

/** `order` after the visible `ids` were put in a new order; hidden ones keep their old neighbour. */
export const reorder = (ids: readonly DockId[], order: readonly DockId[]): readonly DockId[] =>
  arrange([...order, ...ids.filter((id) => !order.includes(id))], ids);

function parseOrder(value: unknown): readonly DockId[] {
  const known = (id: unknown): id is DockId => isTabId(id) || LAUNCHERS.some((launcher) => launcher === id);
  return Array.isArray(value) ? [...new Set(value.filter(known))] : [];
}

/** Every website that should be open, in the order of the dock. */
export const openTabs = (prefs: Pick<Prefs, "apps" | "accounts" | "order">): readonly TabId[] =>
  arrange(WEB_TABS.filter((id) => prefs.apps[id]).flatMap((id) => prefs.accounts[id].map(({ n }) => tabId(id, n))), prefs.order);

/** Accepts anything and falls back field by field, so a damaged entry never breaks the app. */
export function parsePrefs(raw: string | null): Prefs {
  let saved: Loose = {};
  try {
    saved = loose(JSON.parse(raw ?? "{}"));
  } catch {
    // Unreadable settings are replaced by the defaults.
  }
  const chosen = saved.look === LOOK ? saved : {};
  const apps = loose(saved.apps);
  const looks = loose(saved.looks);
  const accounts = loose(saved.accounts);
  const layouts = loose(saved.layouts);
  const sleeps = loose(saved.sleeps);
  return {
    theme: oneOf(THEMES, chosen.theme, DEFAULT_PREFS.theme),
    mode: oneOf(MODES, chosen.mode, DEFAULT_PREFS.mode),
    language: oneOf(LANGUAGES, saved.language, DEFAULT_PREFS.language),
    mar3y: flag(saved.mar3y, DEFAULT_PREFS.mar3y),
    mar3yPlace: oneOf(MAR3Y_PLACES, saved.mar3yPlace, DEFAULT_PREFS.mar3yPlace),
    sidebar: flag(saved.sidebar, DEFAULT_PREFS.sidebar),
    closeToTray: flag(saved.closeToTray, DEFAULT_PREFS.closeToTray),
    icons: oneOf(ICON_SETS, saved.icons, DEFAULT_PREFS.icons),
    iconSize: parseIconSize(saved.iconSize),
    font: oneOf(FONTS, saved.font, DEFAULT_PREFS.font),
    arabicFont: oneOf(ARABIC_FONTS, saved.arabicFont, arabicBefore(saved.font)),
    welcomed: flag(saved.welcomed, DEFAULT_PREFS.welcomed),
    solid: flag(saved.solid, DEFAULT_PREFS.solid),
    // Whoever used Lamma before this choice existed keeps the sign-ins they have.
    sharedEngine: flag(saved.sharedEngine, raw === null),
    sleeps: perTab((id) => flag(sleeps[id], DEFAULT_PREFS.sleeps[id])),
    sleepAfter: SLEEP_AFTER.find((minutes) => minutes === saved.sleepAfter) ?? DEFAULT_PREFS.sleepAfter,
    switcherInSites: flag(saved.switcherInSites, DEFAULT_PREFS.switcherInSites),
    autoUpdate: flag(saved.autoUpdate, DEFAULT_PREFS.autoUpdate),
    apps: perTab((id) => (id === "telegram" && saved.offer !== OFFER) || flag(apps[id], DEFAULT_PREFS.apps[id])),
    order: parseOrder(saved.order),
    layouts: perTab((id) => oneOf(SITE_LAYOUTS, layouts[id], DEFAULT_PREFS.layouts[id])),
    accounts: perTab((id) => parseAccounts(accounts[id])),
    looks: perTab((id) => oneOf(SITE_LOOKS, looks[id], "match")),
    notifications: parseRules(saved.notifications),
  };
}

export const loadPrefs = (): Prefs => parsePrefs(localStorage.getItem(KEY));
export const savePrefs = (prefs: Prefs): void => localStorage.setItem(KEY, JSON.stringify({ ...prefs, look: LOOK, offer: OFFER }));
