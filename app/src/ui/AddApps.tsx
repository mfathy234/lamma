/** The + in the dock: every app at a glance, each one click from being in the dock or not. */
import { useEffect, useRef } from "react";
import { CHAT_TABS, MAIL_TABS, type WebTab } from "../services";
import { useUi } from "./context";
import { Icon, Logo, useServiceNames } from "./parts";

interface Props {
  readonly onMore: () => void;
  readonly onClose: () => void;
}

export function AddApps({ onMore, onClose }: Props) {
  const { prefs, change, t } = useUi();
  const name = useServiceNames();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector("button")?.focus(), []);
  const tiles = (ids: readonly WebTab[]) => (
    <div className="tiles">
      {ids.map((id) => (
        <button key={id} type="button" aria-pressed={prefs.apps[id]} onClick={() => change({ apps: { ...prefs.apps, [id]: !prefs.apps[id] } })}>
          <Logo id={id} />
          <span>{name(id)}</span>
          <Icon name={prefs.apps[id] ? "check" : "add"} size={16} />
        </button>
      ))}
    </div>
  );
  return (
    <div className="veil" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={box} className="switcher addapps" role="dialog" aria-modal="true" aria-labelledby="addapps" onKeyDown={(event) => event.key === "Escape" && onClose()}>
        <h2 id="addapps">{t("Apps in your dock", "التطبيقات في شريطك")}</h2>
        {tiles(CHAT_TABS)}
        <h3>{t("Mail", "البريد")}</h3>
        {tiles(MAIL_TABS)}
        <p className="note">{t("An app you take out closes, and you stay signed in for next time.", "التطبيق الذي تزيله يُغلق، وتبقى مسجّل الدخول للمرة القادمة.")}</p>
        <div className="choices">
          <button type="button" className="secondary" onClick={onMore}>{t("Accounts, looks and layouts", "الحسابات والمظهر والتخطيط")}</button>
          <button type="button" className="primary" onClick={onClose}>{t("Done", "تم")}</button>
        </div>
      </div>
    </div>
  );
}
