/** Small pieces used on every page. */
import {
  Archive, ArrowBendUpLeft, CaretDown, Check, DotsThree, MagnifyingGlass, Plus, ArrowClockwise, ArrowUpRight, Bell, BellSlash, CaretRight, GearSix, House, Info, Minus, Monitor, Moon,
  DownloadSimple, EnvelopeSimple, PencilSimple, SidebarSimple, Square, Sun, Trash, Tray, WifiSlash, X,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { accountOf, serviceOf, type Launcher, type ServiceId, type TabId, type WebTab } from "../services";
import type { TabStatus } from "../useTabs";
import { useUi } from "./context";
import type { IconSet } from "../prefs";
import { GlyphDrawing } from "./glyphs";
import { initialsFor } from "./initials";
import { LOGOS } from "./logos";

const ICONS = {
  add: Plus,
  check: Check,
  down: CaretDown,
  more: DotsThree,
  search: MagnifyingGlass,
  archive: Archive,
  download: DownloadSimple,
  reply: ArrowBendUpLeft,
  trash: Trash,
  tray: Tray,
  unread: EnvelopeSimple,
  write: PencilSimple,
  bell: Bell,
  belloff: BellSlash,
  close: X,
  gear: GearSix,
  home: House,
  info: Info,
  max: Square,
  min: Minus,
  moon: Moon,
  next: CaretRight,
  offline: WifiSlash,
  panel: SidebarSimple,
  reload: ArrowClockwise,
  sun: Sun,
  system: Monitor,
  up: ArrowUpRight,
} as const;
export type IconName = keyof typeof ICONS;

interface IconProps {
  readonly name: IconName;
  readonly size?: number;
  readonly filled?: boolean;
}

export function Icon({ name, size = 18, filled = false }: IconProps) {
  const Drawing = ICONS[name];
  return <Drawing className={`icon i-${name}`} size={size} weight={filled ? "fill" : "regular"} aria-hidden="true" />;
}

interface LogoProps {
  readonly id: TabId | Launcher;
  /** Shows one set regardless of the person's choice, for the choice itself. */
  readonly set?: IconSet;
}

/** An app's icon in the chosen set: its own logo, our drawing, or initials. */
export function Logo({ id, set }: LogoProps) {
  const { prefs } = useUi();
  const own = useAccountNames();
  const icons = set ?? prefs.icons;
  const service: ServiceId = id === "signal" || id === "slack" ? id : serviceOf(id);
  const logo = service === "outlook-work" ? "outlook" : service;
  if (icons === "initials" || icons === "letters") {
    const text = initialsFor(id, set || id === "signal" || id === "slack" ? "" : own(id));
    return <span className={`logo initials ${icons} app-${logo}`} aria-hidden="true">{text}</span>;
  }
  if (icons === "ours" || icons === "line" || icons === "solid") return <span className={icons === "ours" ? "logo ours" : `logo ours ${icons}`} aria-hidden="true"><GlyphDrawing id={service} /></span>;
  return (
    <span className={`logo ${icons} app-${logo}`} aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d={LOGOS[logo]} fill="currentColor" />
      </svg>
    </span>
  );
}

/** The top row of a page. It moves the window; its end is kept free for the window buttons. */
export function Bar({ title, children }: { readonly title: ReactNode; readonly children?: ReactNode }) {
  const { prefs, change, t } = useUi();
  const label = prefs.sidebar ? t("Hide sidebar (Ctrl+B)", "إخفاء الشريط الجانبي (Ctrl+B)") : t("Show sidebar (Ctrl+B)", "إظهار الشريط الجانبي (Ctrl+B)");
  return (
    <header className="bar" data-tauri-drag-region>
      <button
        type="button"
        className="tool"
        aria-label={label}
        title={label}
        aria-expanded={prefs.sidebar}
        onClick={() => change({ sidebar: !prefs.sidebar })}
      >
        <Icon name="panel" />
      </button>
      <div className="bar-title" data-tauri-drag-region>
        {title}
      </div>
      {children}
    </header>
  );
}

export function useServiceNames(): (id: ServiceId) => string {
  const { t } = useUi();
  const names: Readonly<Record<ServiceId, string>> = {
    whatsapp: "WhatsApp",
    messenger: "Messenger",
    instagram: "Instagram",
    discord: "Discord",
    outlook: "Outlook",
    gmail: "Gmail",
    teams: "Teams",
    meet: "Meet",
    telegram: "Telegram",
    "outlook-work": t("Outlook work", "Outlook للعمل"),
    yahoo: "Yahoo",
    icloud: "iCloud",
    proton: "Proton",
    signal: "Signal",
    slack: "Slack",
  };
  return (id) => names[id];
}

/** What the person typed as the name of an account, or empty. */
function useAccountNames(): (id: TabId) => string {
  const { prefs } = useUi();
  return (id) => prefs.accounts[serviceOf(id)].find(({ n }) => n === accountOf(id))?.name.trim() ?? "";
}

/** The person's own name for an account, "Gmail 2" without one, and nothing for an unnamed first account. */
function useOwnNames(): (id: TabId) => string {
  const own = useAccountNames();
  const name = useServiceNames();
  return (id) => {
    const [service, n] = [serviceOf(id), accountOf(id)];
    return own(id) || (n === 1 ? "" : `${name(service)} ${n}`);
  };
}

/** The short name, for under an icon. */
export function useShortNames(): (id: TabId) => string {
  const own = useOwnNames();
  const name = useServiceNames();
  return (id) => own(id) || name(serviceOf(id));
}

/** The full name: "Gmail · Work". */
export function useNames(): (id: TabId | Launcher) => string {
  const own = useOwnNames();
  const name = useServiceNames();
  return (id) => {
    if (id === "signal" || id === "slack") return name(id);
    const service: WebTab = serviceOf(id);
    const mine = own(id);
    return !mine || mine.startsWith(name(service)) ? mine || name(service) : `${name(service)} · ${mine}`;
  };
}

/** Says only what we know: whether the page loaded, never whether someone is signed in. */
export function useStatusText(): (status: TabStatus) => string {
  const { t } = useUi();
  const texts: Readonly<Record<TabStatus, string>> = {
    opening: t("Opening…", "جارٍ الفتح…"),
    reloading: t("Reloading…", "جارٍ إعادة التحميل…"),
    slow: t("Still loading", "ما زال يُحمَّل"),
    open: t("Tab open", "التبويب مفتوح"),
    asleep: t("Asleep", "نائم"),
    failed: t("Couldn’t load", "تعذّر التحميل"),
  };
  return (status) => texts[status];
}

export function Offline() {
  const { t } = useUi();
  return (
    <div className="banner" role="status">
      <Icon name="offline" />
      {t("You are offline. Numbers are the last ones known.", "أنت غير متصل بالإنترنت. الأعداد هي آخر أعداد معروفة.")}
    </div>
  );
}
