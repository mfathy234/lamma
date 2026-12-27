import { Fragment, useState, type ReactNode } from "react";
import type { Page } from "../App";
import { Mar3y, type Mood } from "../companion";
import { arrange, reorder, type DockId } from "../prefs";
import { LAUNCHERS, isMail, type Launcher } from "../services";
import { useReorder } from "../useReorder";
import type { TabView } from "../useTabs";
import { MARK } from "./artwork";
import { useUi } from "./context";
import { Icon, Logo, useNames, useShortNames, useStatusText } from "./parts";

const MOST = 99;
const MAR3Y = 62;
/** Our own drawings fill their box, so they need less room than a logo to look the same size. */
const DRAWING = 0.6;

interface Props {
  readonly page: Page;
  readonly tabs: readonly TabView[];
  readonly mood: Mood;
  readonly hasInbox: boolean;
  readonly onGo: (page: Page) => void;
  readonly onLaunch: (id: Launcher) => void;
  /** Choose which apps are here. */
  readonly onAdd: () => void;
}

const kind = (id: DockId) => (id === "signal" || id === "slack" ? "launcher" : isMail(id) ? "mail" : "chat");

/** Lines between chats, mail and other apps make sense only while the person keeps them apart. */
export function linesBefore(ids: readonly DockId[]): readonly DockId[] {
  const changes = ids.filter((id, index) => index > 0 && kind(id) !== kind(ids[index - 1] as DockId));
  return changes.length === new Set(ids.map(kind)).size - 1 ? changes : [];
}

/** The dock: every app one click away. */
export function Rail({ page, tabs, mood, hasInbox, onGo, onLaunch, onAdd }: Props) {
  const { prefs, change, t } = useUi();
  const name = useNames();
  const drawing = Math.round(prefs.iconSize * DRAWING);
  const shortName = useShortNames();
  const statusText = useStatusText();
  const item = (to: Page, about: string, label: string, face: ReactNode, movable: object = {}) => (
    <button
      {...movable}
      key={to}
      type="button"
      aria-label={about}
      title={about}
      aria-current={page === to ? "page" : undefined}
      onClick={() => onGo(to)}
    >
      <span className="face">{face}</span>
      <span className="name">{label}</span>
    </button>
  );
  const app = (tab: TabView, movable: object) => {
    const state = tab.unread ? `${tab.unread} ${t("unread", "غير مقروء")}` : statusText(tab.status);
    const loading = tab.status === "opening" || tab.status === "reloading";
    return item(
      tab.id,
      `${name(tab.id)} · ${state}`,
      shortName(tab.id),
      <>
        <span className={tab.status === "asleep" ? "dim" : undefined}><Logo id={tab.id} /></span>
        {tab.unread > 0 && (
          <span className={isMail(tab.id) ? "count calm" : "count"}>{tab.unread > MOST ? `${MOST}+` : tab.unread}</span>
        )}
        {loading && <span className="busy" />}
      </>,
      movable,
    );
  };
  const launcher = (id: Launcher, movable: object) => {
    const about = t(`Open the ${name(id)} app`, `فتح تطبيق ${name(id)}`);
    return (
      <button key={id} {...movable} type="button" className="away" aria-label={about} title={about} onClick={() => onLaunch(id)}>
        <span className="face">
          <Logo id={id} />
        </span>
        <span className="name">{name(id)}</span>
      </button>
    );
  };
  const [movedTo, setMovedTo] = useState("");
  const ids = arrange<DockId>([...tabs.map((tab) => tab.id), ...LAUNCHERS], prefs.order);
  const { list, place, dragging } = useReorder(ids, (order, id) => {
    change({ order: reorder(order, prefs.order) });
    setMovedTo(t(`${name(id)}: place ${order.indexOf(id) + 1} of ${order.length}`, `${name(id)}: الموضع ${order.indexOf(id) + 1} من ${order.length}`));
  });
  const lines = linesBefore(ids);
  const add = t("Add or remove apps", "إضافة تطبيقات أو إزالتها");
  return (
    <nav className="rail" aria-label={t("Main", "القائمة الرئيسية")} data-tauri-drag-region>
      {item(
        "home",
        t("Home", "الرئيسية"),
        t("Home", "الرئيسية"),
        <span className="mark" dangerouslySetInnerHTML={{ __html: MARK }} />,
      )}
      {hasInbox && item("inbox", t("Inbox, all accounts", "الوارد، كل الحسابات"), t("Inbox", "الوارد"), <Icon name="tray" size={drawing} filled={page === "inbox"} />)}
      <hr />
      <div className={dragging ? "apps dragging" : "apps"} {...list}>
        {ids.map((id, index) => {
          const movable = { "data-item": id, "aria-keyshortcuts": "Alt+ArrowUp Alt+ArrowDown", ...place(index) };
          const tab = tabs.find((one) => one.id === id);
          return (
            <Fragment key={id}>
              {lines.includes(id) && <hr />}
              {tab ? app(tab, movable) : launcher(id as Launcher, movable)}
            </Fragment>
          );
        })}
      </div>
      <span className="unseen" role="status">{movedTo}</span>
      <button type="button" className="add" aria-label={add} title={add} onClick={onAdd}>
        <Icon name="add" size={18} />
      </button>
      {/* Home has the big one. */}
      {prefs.mar3y && prefs.mar3yPlace === "window" && page !== "home" && (
        <div className="pet">
          <Mar3y mood={mood} size={MAR3Y} language={prefs.language} menu={false} />
        </div>
      )}
      {item("settings", t("Settings", "الإعدادات"), t("Settings", "الإعدادات"), <Icon name="gear" size={drawing} filled={page === "settings"} />)}
    </nav>
  );
}
