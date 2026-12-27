/** Ctrl+K: type a few letters and go. */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { Page } from "../App";
import { LAUNCHERS, type Launcher } from "../services";
import type { TabView } from "../useTabs";
import { useUi } from "./context";
import { Icon, Logo, useNames } from "./parts";

interface Place {
  readonly key: string;
  readonly name: string;
  readonly icon: ReactNode;
  readonly unread: number;
  readonly go: () => void;
}

/** Names that start with the letters come first, then those that contain them. */
export function findPlaces<T extends { readonly name: string }>(places: readonly T[], typed: string): readonly T[] {
  const wanted = typed.trim().toLocaleLowerCase();
  if (!wanted) return places;
  const rank = ({ name }: T) => {
    const at = name.toLocaleLowerCase().split(/[\s·]+/).findIndex((word) => word.startsWith(wanted));
    return at >= 0 ? at : name.toLocaleLowerCase().includes(wanted) ? 50 : -1;
  };
  return places.filter((place) => rank(place) >= 0).toSorted((a, b) => rank(a) - rank(b));
}

interface Props {
  readonly tabs: readonly TabView[];
  readonly hasInbox: boolean;
  readonly onGo: (page: Page) => void;
  readonly onLaunch: (id: Launcher) => void;
  readonly onClose: () => void;
}

export function Switcher({ tabs, hasInbox, onGo, onLaunch, onClose }: Props) {
  const { t } = useUi();
  const name = useNames();
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [chosen, setChosen] = useState(0);
  useEffect(() => input.current?.focus(), []);

  const page = (to: "home" | "inbox" | "settings", label: string, icon: "home" | "tray" | "gear"): Place => ({
    key: to, name: label, icon: <Icon name={icon} size={22} />, unread: 0, go: () => onGo(to),
  });
  const places: readonly Place[] = [
    ...tabs
      .map((tab): Place => ({ key: tab.id, name: name(tab.id), icon: <Logo id={tab.id} />, unread: tab.unread, go: () => onGo(tab.id) })),
    page("home", t("Home", "الرئيسية"), "home"),
    ...(hasInbox ? [page("inbox", t("Inbox", "الوارد"), "tray")] : []),
    ...LAUNCHERS.map((id): Place => ({ key: id, name: name(id), icon: <Logo id={id} />, unread: 0, go: () => onLaunch(id) })),
    page("settings", t("Settings", "الإعدادات"), "gear"),
  ];
  const found = findPlaces(places, typed);
  const at = Math.min(chosen, found.length - 1);
  const pick = (place: Place | undefined) => {
    if (!place) return;
    onClose();
    place.go();
  };
  const keys = (event: KeyboardEvent) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step && found.length) setChosen((at + step + found.length) % found.length);
    else if (event.key === "Enter") pick(found[at]);
    else if (event.key === "Escape") onClose();
    else return;
    event.preventDefault();
  };
  return (
    <div className="veil" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="switcher" role="dialog" aria-label={t("Go to", "انتقل إلى")} onKeyDown={keys}>
        <input
          ref={input}
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="places"
          aria-activedescendant={found[at] ? `place-${found[at].key}` : undefined}
          placeholder={t("Go to an app or account", "انتقل إلى تطبيق أو حساب")}
          value={typed}
          onChange={(event) => { setTyped(event.target.value); setChosen(0); }}
        />
        <div id="places" role="listbox" aria-label={t("Apps", "التطبيقات")}>
          {found.map((place, index) => (
            <div
              key={place.key}
              id={`place-${place.key}`}
              role="option"
              aria-selected={index === at}
              ref={index === at ? (node) => node?.scrollIntoView?.({ block: "nearest" }) : undefined}
              onPointerMove={() => setChosen(index)}
              onClick={() => pick(place)}
            >
              <span className="face">{place.icon}</span>
              {place.name}
              {place.unread > 0 && <small>{place.unread}</small>}
            </div>
          ))}
          {!found.length && <p className="note">{t("Nothing by that name.", "لا يوجد شيء بهذا الاسم.")}</p>}
        </div>
      </div>
    </div>
  );
}
