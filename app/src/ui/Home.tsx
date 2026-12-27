import { useEffect, useState } from "react";
import type { Notified } from "../bridge";
import type { Mood } from "../companion";
import { serviceOf, hidesCount, isMail, totalUnread, type TabId } from "../services";
import type { TabView } from "../useTabs";
import { clock, today, useUi } from "./context";
import { Mar3ySpot } from "./Mar3ySpot";
import { Bar, Icon, Logo, useNames, useStatusText } from "./parts";

const MINUTE = 60_000;
const JUST_ARRIVED = 2 * MINUTE;
const LATEST = 6;

export function useNow(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE / 2);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function moodFor(now: number, lastAlert: number | undefined): Mood {
  if (lastAlert !== undefined && now - lastAlert < JUST_ARRIVED) return "waiting";
  return new Date(now).getHours() < 6 ? "sleeping" : "idle";
}

interface Props {
  readonly tabs: readonly TabView[];
  readonly alerts: readonly Notified[];
  readonly now: number;
  readonly onOpen: (id: TabId) => void;
}

/** The number that matters, and where it is, as the page's headline. */
function Headline({ tabs, waiting }: { readonly tabs: readonly TabView[]; readonly waiting: readonly TabView[] }) {
  const { t } = useUi();
  const name = useNames();
  const total = totalUnread(tabs);
  const top = waiting[0];
  if (!top)
    return (
      <h1>
        {tabs.some((tab) => tab.status === "opening")
          ? t("Checking your apps…", "جارٍ التحقق من تطبيقاتك…")
          : t("Nothing is waiting", "لا شيء ينتظرك")}
      </h1>
    );
  const where =
    waiting.length === 1
      ? t(`all in ${name(top.id)}`, `كلها في ${name(top.id)}`)
      : top.unread * 2 > total
        ? t(`mostly in ${name(top.id)}`, `معظمها في ${name(top.id)}`)
        : t(`across ${waiting.length} apps`, `في ${waiting.length} تطبيقات`);
  return (
    <h1>
      {t(`${total} unread,`, `${total} غير مقروءة،`)} <br />
      <span>{where}</span>
    </h1>
  );
}

function Row({ tab, last, onOpen }: { readonly tab: TabView; readonly last?: Notified; readonly onOpen: Props["onOpen"] }) {
  const { prefs, t } = useUi();
  const name = useNames();
  const statusText = useStatusText();
  const calm = tab.unread === 0;
  const mail = isMail(tab.id);
  const quiet = mail && tab.status === "open";
  const detail = last
    ? t(`Last message ${clock(last.at, prefs.language)}`, `آخر رسالة ${clock(last.at, prefs.language)}`)
    : quiet && calm
      ? hidesCount(tab.id)
        ? t("Open it to see new mail", "افتحه لرؤية البريد الجديد")
        : t("No unread mail shown", "لا يظهر بريد غير مقروء")
    : calm || (tab.status !== "open" && tab.status !== "asleep")
      ? statusText(tab.status)
      : "";
  return (
    <button type="button" className={`row app-${serviceOf(tab.id)}${calm || mail ? " calm" : ""}`} onClick={() => onOpen(tab.id)}>
      <Logo id={tab.id} />
      <span className="what">
        <b>{name(tab.id)}</b>
        {detail && <small className={tab.status === "failed" ? "failed" : undefined}>{detail}</small>}
      </span>
      {!calm && (
        <span className="many" aria-label={`${tab.unread} ${t("unread", "غير مقروء")}`}>
          {tab.unread}
        </span>
      )}
      <Icon name="next" />
    </button>
  );
}

function Aside({ alerts, onOpen }: Pick<Props, "alerts" | "onOpen">) {
  const { prefs, t } = useUi();
  const name = useNames();
  return (
    <aside className="aside">
      <section>
        <h2 className="label">{t("Latest", "الأحدث")}</h2>
        {alerts.length === 0 && (
          <p className="note">{t("New messages show up here as they arrive.", "تظهر الرسائل الجديدة هنا فور وصولها.")}</p>
        )}
        <div className="feed">
          {alerts.slice(0, LATEST).map((alert, index) => (
            <button key={`${alert.at}-${index}`} type="button" onClick={() => onOpen(alert.id)}>
              <Logo id={alert.id} />
              {name(alert.id)}
              <time>{clock(alert.at, prefs.language)}</time>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
}

export function Home({ tabs, alerts, now, onOpen }: Props) {
  const { prefs, t } = useUi();
  const chats = tabs.filter((tab) => !isMail(tab.id));
  const mail = tabs.filter((tab) => isMail(tab.id));
  const waiting = chats.filter((tab) => tab.unread > 0).toSorted((a, b) => b.unread - a.unread);
  const calm = chats.filter((tab) => tab.unread === 0);
  const rows = (list: readonly TabView[]) =>
    list.map((tab) => <Row key={tab.id} tab={tab} last={alerts.find((alert) => alert.id === tab.id)} onOpen={onOpen} />);
  return (
    <>
      <Bar title="" />
      <div className="home">
        <div className="wrap">
          <div className="lead">
            <p>{today(now, prefs.language)}</p>
            <Headline tabs={chats} waiting={waiting} />
            <Mar3ySpot mood={moodFor(now, alerts[0]?.at)} />
          </div>
          <div className="columns">
            <section>
              {waiting.length > 0 && (
                <>
                  <h2 className="label">{t("Who needs me", "من ينتظر ردّي")}</h2>
                  <div className="rows waiting">{rows(waiting)}</div>
                </>
              )}
              {calm.length > 0 && (
                <>
                  <h2 className="label">{waiting.length ? t("Quiet", "هادئة") : t("Your apps", "تطبيقاتك")}</h2>
                  <div className="rows">{rows(calm)}</div>
                </>
              )}
              {mail.length > 0 && (
                <>
                  <h2 className="label">{t("Mail", "البريد")}</h2>
                  <div className="rows">{rows(mail)}</div>
                </>
              )}
            </section>
            <Aside alerts={alerts} onOpen={onOpen} />
          </div>
        </div>
      </div>
    </>
  );
}
