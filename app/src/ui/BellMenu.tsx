import { useEffect, useRef } from "react";
import type { Notified } from "../bridge";
import { FOREVER } from "../prefs";
import type { TabId } from "../services";
import type { Quiet } from "../useNotifications";
import { clock, useUi } from "./context";
import { Icon, Logo, useNames } from "./parts";

const HOUR = 3_600_000;

interface Props {
  readonly items: readonly Notified[];
  readonly quiet: Quiet | null;
  readonly onOpen: (id: TabId) => void;
  readonly onSettings: () => void;
  readonly onClose: () => void;
}

export function useQuietText(): (quiet: Quiet | null) => string {
  const { prefs, t } = useUi();
  return (quiet) => {
    switch (quiet?.why) {
      case undefined:
        return t("On", "تعمل");
      case "off":
        return t("All notifications are off", "كل الإشعارات متوقفة");
      case "sharing":
        return t(`Paused: ${quiet.app} is capturing your screen`, `متوقفة مؤقتًا: ${quiet.app} يلتقط شاشتك`);
      case "hours": {
        const time = clock(new Date().setHours(0, quiet.to, 0, 0), prefs.language);
        return t(`Quiet hours until ${time}`, `ساعات هادئة حتى ${time}`);
      }
      case "paused": {
        // FOREVER is past the last valid date, so it must never be formatted.
        if (quiet.until === FOREVER) return t("Paused until you turn them back on", "متوقفة حتى تعيد تشغيلها");
        const time = clock(quiet.until, prefs.language);
        return t(`Paused until ${time}`, `متوقفة حتى ${time}`);
      }
    }
  };
}

export function BellMenu({ items, quiet, onOpen, onSettings, onClose }: Props) {
  const { prefs, change, t } = useUi();
  const name = useNames();
  const text = useQuietText();
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    menu.current?.querySelector<HTMLButtonElement>(".pauses button")?.focus();
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (!menu.current?.contains(target) && !target.closest(".bell")) onClose();
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [onClose]);

  const pause = (pausedUntil: number | null) => change({ notifications: { ...prefs.notifications, pausedUntil } });

  return (
    <div ref={menu} className="bellmenu" role="dialog" aria-label={t("Notifications", "الإشعارات")}>
      <div className="top">
        <h2>{t("Notifications", "الإشعارات")}</h2>
        <button
          type="button"
          className="tool"
          aria-label={t("Notification settings", "إعدادات الإشعارات")}
          onClick={onSettings}
        >
          <Icon name="gear" />
        </button>
      </div>
      <p className="bellstate" role="status">
        <Icon name={quiet ? "belloff" : "bell"} size={16} />
        {text(quiet)}
      </p>
      <div className="pauses">
        {quiet?.why === "off" && (
          <button type="button" className="secondary" onClick={onSettings}>
            {t("Turn on in Settings", "التشغيل من الإعدادات")}
          </button>
        )}
        {quiet?.why === "paused" && (
          <button type="button" className="primary" onClick={() => pause(null)}>
            {t("Turn back on", "إعادة التشغيل")}
          </button>
        )}
        {(!quiet || quiet.why === "sharing" || quiet.why === "hours") && (
          <>
            <button type="button" className="secondary" onClick={() => pause(Date.now() + HOUR)}>
              {t("Pause 1 hour", "إيقاف لساعة")}
            </button>
            <button type="button" className="secondary" onClick={() => pause(FOREVER)}>
              {t("Until I turn it back on", "حتى أعيد تشغيلها")}
            </button>
          </>
        )}
      </div>
      <div className="feed">
        {items.length === 0 && <p className="note" style={{ paddingInline: 10 }}>{t("Nothing new since Lamma started.", "لا جديد منذ تشغيل Lamma.")}</p>}
        {items.map((item, index) => (
          <button key={`${item.at}-${index}`} type="button" onClick={() => onOpen(item.id)}>
            <Logo id={item.id} />
            {name(item.id)}
            <time>{clock(item.at, prefs.language)}</time>
          </button>
        ))}
      </div>
      <small>
        {t(
          "Only the app and the time are kept here, never message text.",
          "يُحفظ هنا اسم التطبيق والوقت فقط، وليس نص الرسالة.",
        )}
      </small>
    </div>
  );
}
