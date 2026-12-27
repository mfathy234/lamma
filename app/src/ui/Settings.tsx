import { useEffect, useRef, useState, type ReactNode } from "react";
import { forgetAccount, setStartsWithWindows, startsWithWindows } from "../bridge";
import type { LockState } from "../lock";
import { disconnectMail, type MailAccounts } from "../mail";
import { LONGEST_NAME, MAR3Y_PLACES, SITE_LAYOUTS, SITE_LOOKS, SLEEP_AFTER, type NotificationRules, type Prefs, type SiteLook } from "../prefs";
import { CHAT_TABS, MAIL_TABS, MOST_ACCOUNTS, WEB_TABS, canUnify, tabId, type TabId, type WebTab } from "../services";
import { canStyle } from "../sites/css";
import { canArrange } from "../sites/layout";
import { clock, moment, useUi } from "./context";
import { Bar, Logo, useNames, useServiceNames } from "./parts";
import { Security } from "./Security";
import { Select } from "./Select";
import type { Updates } from "../useUpdate";
import { UpdateSettings } from "./Update";
import { useConfirm } from "./useConfirm";
import { FontPicker, IconPicker, IconSizePicker, LanguagePicker, ModePicker, Swatch, Switch, THEME_NAMES, ThemePicker } from "./pickers";

/** Tells the app that an account is gone. */
type Forgotten = (id: TabId) => Promise<void>;

export type SettingsTab = "appearance" | "notifications" | "apps" | "security" | "general";

function Appearance() {
  const { prefs, change, t } = useUi();
  return (
    <>
      <ThemePicker />
      <IconPicker />
      <IconSizePicker />
      <FontPicker />
      <ModePicker />
      <LanguagePicker />
      <Switch
        title={t("Show Mar3y", "إظهار مرعي")}
        note={t("Click to pet him, right-click to bring him something.", "انقر لتدليله، وانقر بالزر الأيمن لتحضر له شيئًا.")}
        on={prefs.mar3y}
        onChange={(mar3y) => change({ mar3y })}
      />
      {prefs.mar3y && (
        <div className="setting">
          <span className="what">
            <b>{t("Where Mar3y lives", "مكان مرعي")}</b>
            <small>{t("On the screen you can drag him anywhere. He shows only while Lamma does.", "على الشاشة يمكنك سحبه إلى أي مكان، ويظهر فقط ما دام Lamma ظاهرًا.")}</small>
          </span>
          <div className="segment" role="group" aria-label={t("Where Mar3y lives", "مكان مرعي")}>
            {MAR3Y_PLACES.map((id) => (
              <button key={id} type="button" aria-pressed={prefs.mar3yPlace === id} onClick={() => change({ mar3yPlace: id })}>
                {id === "screen" ? t("On the screen", "على الشاشة") : t("In the window", "داخل النافذة")}
              </button>
            ))}
          </div>
        </div>
      )}
      <Switch
        title={t("Reduce transparency", "تقليل الشفافية")}
        note={t("Solid surfaces instead of glass.", "أسطح صلبة بدلًا من الزجاج.")}
        on={prefs.solid}
        onChange={(solid) => change({ solid })}
      />
    </>
  );
}

const HOUR = 3_600_000;
const HALF_HOUR = 30;
/** Every half hour, and the time that is set now. */
const times = (now: number, language: Prefs["language"]) =>
  [...new Set([...Array.from({ length: 48 }, (_, i) => i * HALF_HOUR), now])]
    .toSorted((a, b) => a - b)
    .map((value) => ({ value, label: clock(new Date().setHours(0, value, 0, 0), language) }));
const tomorrow = () => {
  const day = new Date();
  day.setDate(day.getDate() + 1);
  return day.setHours(8, 0, 0, 0);
};

/** Holds one app's notifications back for a while. */
function Snooze({ id, until, onSet }: { readonly id: WebTab; readonly until: number | null; readonly onSet: (until: number | null) => void }) {
  const { prefs, t } = useUi();
  const name = useServiceNames()(id);
  const active = until !== null && until > Date.now();
  return (
    <Select
      label={t(`Snooze ${name}`, `تأجيل ${name}`)}
      value={active ? "active" : "off"}
      options={[
        { value: "off", label: t("Not snoozed", "غير مؤجل") },
        ...(active ? [{ value: "active", label: t(`Until ${moment(until, prefs.language)}, ${clock(until, prefs.language)}`, `حتى ${moment(until, prefs.language)}، ${clock(until, prefs.language)}`) }] : []),
        { value: "1", label: t("For 1 hour", "لساعة") },
        { value: "4", label: t("For 4 hours", "لـ 4 ساعات") },
        { value: "tomorrow", label: t("Until tomorrow, 8:00", "حتى الغد 8:00") },
      ]}
      onChange={(chosen) =>
        onSet(chosen === "off" ? null : chosen === "tomorrow" ? tomorrow() : chosen === "active" ? until : Date.now() + Number(chosen) * HOUR)}
    />
  );
}

function Notifications() {
  const { prefs, change, t } = useUi();
  const name = useServiceNames();
  const rules = prefs.notifications;
  const set = (next: Partial<NotificationRules>) => change({ notifications: { ...rules, ...next } });
  const setApp = (id: WebTab, next: Partial<NotificationRules["apps"][WebTab]>) =>
    set({ apps: { ...rules.apps, [id]: { ...rules.apps[id], ...next } } });
  const column = { on: t("Notifications", "الإشعارات"), windows: t("Windows notifications", "إشعارات ويندوز") };
  return (
    <>
      <Switch
        title={t("All notifications", "كل الإشعارات")}
        note={t("Off silences every app. Unread numbers stay on.", "الإيقاف يُسكت كل التطبيقات. تبقى أعداد غير المقروء ظاهرة.")}
        on={rules.on}
        onChange={(on) => set({ on })}
      />
      <Switch
        title={t("Show message text", "عرض نص الرسالة")}
        note={t("Off shows only the app name.", "عند الإيقاف يظهر اسم التطبيق فقط.")}
        on={rules.showText}
        onChange={(showText) => set({ showText })}
      />
      <Switch
        title={t("Pause while I share my screen", "إيقاف مؤقت أثناء مشاركة الشاشة")}
        note={t(
          "Best effort: pauses when Lamma detects an app capturing the screen, and can miss some.",
          "بأفضل جهد: تتوقف عند رصد تطبيق يلتقط الشاشة، وقد لا يُرصد بعضها.",
        )}
        on={rules.pauseWhileSharing}
        onChange={(pauseWhileSharing) => set({ pauseWhileSharing })}
      />
      <Switch
        title={t("Quiet hours", "ساعات هادئة")}
        note={t("Every day. What arrives is still listed under the bell.", "كل يوم. وما يصل يبقى مدرجًا تحت الجرس.")}
        on={rules.quietHours.on}
        onChange={(on) => set({ quietHours: { ...rules.quietHours, on } })}
      />
      {rules.quietHours.on && (
        <div className="setting hours">
          {(["from", "to"] as const).map((end) => (
            <div key={end}>
              {end === "from" ? t("From", "من") : t("To", "إلى")}
              <Select
                label={end === "from" ? t("From", "من") : t("To", "إلى")}
                value={rules.quietHours[end]}
                options={times(rules.quietHours[end], prefs.language)}
                onChange={(minute) => set({ quietHours: { ...rules.quietHours, [end]: minute } })}
              />
            </div>
          ))}
        </div>
      )}
      <h3 id="per-app">{t("Per app", "لكل تطبيق")}</h3>
      <div className="pertable" role="group" aria-labelledby="per-app">
        <div className="perrow note4 perhead" aria-hidden="true">
          <span />
          <span>{column.on}</span>
          <span>{column.windows}</span>
          <span>{t("Snooze", "تأجيل")}</span>
        </div>
        {WEB_TABS.filter((id) => prefs.apps[id]).map((id) => {
          const app = rules.apps[id];
          return (
            <div className="perrow note4" key={id}>
              <span>
                <Logo id={id} />
                {name(id)}
              </span>
              <input
                type="checkbox"
                aria-label={`${name(id)} · ${column.on}`}
                checked={app.on}
                disabled={!rules.on}
                onChange={(event) => setApp(id, { on: event.target.checked })}
              />
              <input
                type="checkbox"
                aria-label={`${name(id)} · ${column.windows}`}
                checked={app.on && app.windows}
                disabled={!rules.on || !app.on}
                onChange={(event) => setApp(id, { windows: event.target.checked })}
              />
              <Snooze id={id} until={app.until} onSet={(until) => setApp(id, { until })} />
            </div>
          );
        })}
      </div>
      <p className="note">
        {t(
          "With Windows notifications off, an app’s alerts appear only under the bell in Lamma.",
          "عند إيقاف إشعارات ويندوز تظهر تنبيهات التطبيق تحت الجرس داخل Lamma فقط.",
        )}
      </p>
    </>
  );
}

/** The accounts of one app: name them, add one, remove one. */
function Accounts({ id, onRemove }: { readonly id: WebTab; readonly onRemove: (tab: TabId) => void }) {
  const { prefs, change, t } = useUi();
  const name = useServiceNames();
  const fullName = useNames();
  const accounts = prefs.accounts[id];
  const save = (next: typeof accounts) => change({ accounts: { ...prefs.accounts, [id]: next } });
  const free = Array.from({ length: MOST_ACCOUNTS }, (_, i) => i + 1).find((n) => accounts.every((account) => account.n !== n));
  return (
    <div className="accounts">
      {accounts.length > 1 &&
        accounts.map((account) => {
          const tab = tabId(id, account.n);
          const label = t(`Name of account ${account.n}`, `اسم الحساب ${account.n}`);
          return (
            <div key={account.n}>
              <input
                type="text"
                aria-label={`${name(id)} · ${label}`}
                placeholder={account.n === 1 ? t("Name, such as Personal", "اسم مثل: شخصي") : t("Name, such as Work", "اسم مثل: العمل")}
                maxLength={LONGEST_NAME}
                value={account.name}
                onChange={(event) =>
                  save(accounts.map((other) => (other.n === account.n ? { ...other, name: event.target.value } : other)))
                }
              />
              {account.n > 1 && (
                <button type="button" className="quiet-button" aria-label={t(`Remove ${fullName(tab)}`, `إزالة ${fullName(tab)}`)} onClick={() => onRemove(tab)}>
                  {t("Remove", "إزالة")}
                </button>
              )}
            </div>
          );
        })}
      {free && (
        <button
          type="button"
          className="quiet-button"
          aria-label={t(`Add another ${name(id)} account`, `إضافة حساب ${name(id)} آخر`)}
          onClick={() => save([...accounts, { n: free, name: "" }].toSorted((a, b) => a.n - b.n))}
        >
          {t("Add account", "إضافة حساب")}
        </button>
      )}
    </div>
  );
}

/** Removing an account signs it out, so it is named and asked for first. */
function useRemoval(onForgotten: Forgotten) {
  const { prefs, change, t } = useUi();
  const name = useNames();
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<TabId | null>(null);
  const [state, setState] = useState<"ask" | "busy" | "failed">("ask");
  const ask = (next: TabId) => {
    setTab(next);
    setState("ask");
    dialog.current?.showModal();
  };
  const remove = async (gone: TabId) => {
    setState("busy");
    try {
      await forgetAccount(gone);
    } catch (error) {
      console.error(`could not sign ${gone} out`, error);
      setState("failed");
      return;
    }
    await onForgotten(gone);
    dialog.current?.close();
    setTab(null);
    const rest = WEB_TABS.map((id) => [id, prefs.accounts[id].filter((account) => tabId(id, account.n) !== gone)] as const);
    change({ accounts: Object.fromEntries(rest) as unknown as Prefs["accounts"] });
  };
  const who = tab ? name(tab) : "";
  const box = (
    <dialog ref={dialog} aria-labelledby="removal" onCancel={(event) => state === "busy" && event.preventDefault()}>
      <h2 id="removal">{t(`Remove ${who}?`, `إزالة ${who}؟`)}</h2>
      <p>
        {state === "failed"
          ? t(`${who} could not be signed out, so it is still here. Try again.`, `تعذّر تسجيل خروج ${who} فبقي كما هو. حاول مجددًا.`)
          : t(
              `This signs ${who} out of Lamma on this computer. Your account and its messages stay as they are.`,
              `سيؤدي هذا إلى تسجيل خروج ${who} من Lamma على هذا الجهاز. يبقى حسابك ورسائله كما هي.`,
            )}
      </p>
      <div className="choices">
        <button type="button" className="secondary" autoFocus disabled={state === "busy"} onClick={() => dialog.current?.close()}>
          {t("Keep it", "إبقاء")}
        </button>
        <button type="button" className="danger" disabled={state === "busy"} onClick={() => tab && void remove(tab)}>
          {state === "busy" ? t("Signing out…", "جارٍ تسجيل الخروج…") : t(`Remove ${who}`, `إزالة ${who}`)}
        </button>
      </div>
    </dialog>
  );
  return { ask, box };
}

/** Mail accounts that Lamma shows itself. */
function Connected({ mail, onForgotten }: { readonly mail: MailAccounts; readonly onForgotten: Forgotten }) {
  const { t } = useUi();
  const name = useNames();
  const confirm = useConfirm();
  const [problem, setProblem] = useState("");
  if (!mail.accounts.length) return null;
  const disconnect = async (id: TabId) => {
    setProblem("");
    try {
      await disconnectMail(id);
      await onForgotten(id);
    } catch (error) {
      console.error(`could not disconnect ${id}`, error);
      setProblem(t(`${name(id)} could not be disconnected. Try again.`, `تعذّر فصل ${name(id)}. حاول مجددًا.`));
    }
  };
  return (
    <>
      <h3>{t("Connected to Lamma mail", "مرتبط ببريد Lamma")}</h3>
      {mail.accounts.map(({ id, address }) => (
        <div className="setting" key={id}>
          <span className="what"><b>{name(id)}</b><small dir="ltr">{address}</small></span>
          <button
            type="button"
            className="quiet-button"
            onClick={() =>
              confirm.ask({
                title: t(`Disconnect ${address}?`, `فصل ${address}؟`),
                text: t("Lamma forgets its key to this mail. The mail itself stays as it is.", "ينسى Lamma مفتاحه إلى هذا البريد. ويبقى البريد نفسه كما هو."),
                yes: t(`Disconnect ${address}`, `فصل ${address}`),
                act: () => void disconnect(id),
              })
            }
          >
            {t("Disconnect", "فصل")}
          </button>
        </div>
      ))}
      <p role="status" className="failed">{problem}</p>
      {confirm.box}
    </>
  );
}

function Apps({ mail, onForgotten }: { readonly mail: MailAccounts; readonly onForgotten: Forgotten }) {
  const removal = useRemoval(onForgotten);
  const engine = useConfirm();
  const { prefs, change, t } = useUi();
  const askEngine = (sharedEngine: boolean) =>
    engine.ask({
      title: sharedEngine ? t("Switch to one shared browser?", "التبديل إلى متصفح مشترك واحد؟") : t("Switch to separate browsers?", "التبديل إلى متصفحات منفصلة؟"),
      text: sharedEngine
        ? t(
            "All apps reload and ask you to sign in again, which ends any call. Nothing is deleted: your present sign-ins come back if you switch this off.",
            "ستُعاد كل التطبيقات وتطلب تسجيل الدخول من جديد، وتنتهي أي مكالمة. لا يُحذف شيء: تعود تسجيلاتك الحالية إذا أوقفت هذا الخيار.",
          )
        : t(
            "All apps reload, which ends any call, and use the sign-ins from before the shared browser. Apps you signed in to only there ask again. Nothing is deleted.",
            "ستُعاد كل التطبيقات وتنتهي أي مكالمة، وتعود إلى تسجيلات الدخول السابقة للمتصفح المشترك. ما سجّلت فيه هناك فقط سيطلب الدخول من جديد. لا يُحذف شيء.",
          ),
      yes: sharedEngine ? t("Use one shared browser", "استخدام متصفح مشترك") : t("Use separate browsers", "استخدام متصفحات منفصلة"),
      no: t("Cancel", "إلغاء"),
      act: () => change({ sharedEngine }),
    });
  const name = useServiceNames();
  const lookName = (look: SiteLook) =>
    look === "match" ? t("Match Lamma", "مثل Lamma") : look === "original" ? t("Its own look", "مظهره الأصلي") : THEME_NAMES[look];
  const list = (ids: readonly WebTab[]) =>
    ids.map((id) => (
      <div className="app" key={id}>
      <div className="perrow wide">
        <span>
          <Logo id={id} />
          {name(id)}
        </span>
        <input
          type="checkbox"
          aria-label={t(`Show ${name(id)}`, `إظهار ${name(id)}`)}
          checked={prefs.apps[id]}
          onChange={(event) => change({ apps: { ...prefs.apps, [id]: event.target.checked } })}
        />
        {canStyle(id) ? (
          <Select
            label={t(`Look of ${name(id)}`, `مظهر ${name(id)}`)}
            value={prefs.looks[id]}
            disabled={!prefs.apps[id]}
            options={SITE_LOOKS.map((look) => ({ value: look, label: lookName(look), before: look !== "match" && look !== "original" && <Swatch theme={look} /> }))}
            onChange={(look) => change({ looks: { ...prefs.looks, [id]: look } })}
          />
        ) : (
          <small>{t("Its own look", "مظهره الأصلي")}</small>
        )}
        {canArrange(id) || canUnify(id) ? (
          <Select
            label={t(`Layout of ${name(id)}`, `تخطيط ${name(id)}`)}
            value={prefs.layouts[id]}
            disabled={!prefs.apps[id]}
            options={SITE_LAYOUTS.map((layout) => ({
              value: layout,
              label: layout === "original" ? t("Its own layout", "تخطيطه الأصلي") : canUnify(id) ? t("Lamma mail", "بريد Lamma") : t("Lamma layout", "تخطيط Lamma"),
            }))}
            onChange={(layout) => change({ layouts: { ...prefs.layouts, [id]: layout } })}
          />
        ) : (
          <small>{t("Its own layout", "تخطيطه الأصلي")}</small>
        )}
        <input
          type="checkbox"
          aria-label={t(`Let ${name(id)} sleep`, `السماح بنوم ${name(id)}`)}
          // Mail that Lamma shows itself has no website that could sleep.
          checked={prefs.sleeps[id] && !(canUnify(id) && prefs.layouts[id] === "ours")}
          disabled={!prefs.apps[id] || (canUnify(id) && prefs.layouts[id] === "ours")}
          onChange={(event) => change({ sleeps: { ...prefs.sleeps, [id]: event.target.checked } })}
        />
      </div>
      {prefs.apps[id] && <Accounts id={id} onRemove={removal.ask} />}
      </div>
    ));
  return (
    <>
      {removal.box}
      {engine.box}
      <div className="perrow wide perhead" aria-hidden="true">
        <span />
        <span>{t("Show", "إظهار")}</span>
        <span>{t("Look", "المظهر")}</span>
        <span>{t("Layout", "التخطيط")}</span>
        <span>{t("Sleeps", "ينام")}</span>
      </div>
      <h3>{t("Chat", "المحادثات")}</h3>
      <div>{list(CHAT_TABS)}</div>
      <h3>{t("Mail", "البريد")}</h3>
      <div>{list(MAIL_TABS)}</div>
      <Connected mail={mail} onForgotten={onForgotten} />
      <h3>{t("Memory", "الذاكرة")}</h3>
      <div className="setting">
        <span className="what">
          <b>{t("Sleep after", "النوم بعد")}</b>
          <small>
            {t(
              "Apps marked “Sleeps” close when you have not looked at them for this long, and open again when you go back. Asleep, they send no notifications, and unsent text can be lost. Sound, such as a call, keeps an app awake.",
              "التطبيقات المحددة «ينام» تُغلق إن لم تنظر إليها هذه المدة وتُفتح عند العودة إليها. أثناء النوم لا ترسل إشعارات، وقد يضيع نص لم تُرسله. الصوت، كالمكالمات، يُبقي التطبيق مستيقظًا.",
            )}
          </small>
        </span>
        <Select
          label={t("Sleep after", "النوم بعد")}
          value={prefs.sleepAfter}
          options={SLEEP_AFTER.map((n) => ({ value: n, label: n < 60 ? t(`${n} min`, `${n} دقيقة`) : n === 60 ? t("1 hour", "ساعة") : t("2 hours", "ساعتين") }))}
          onChange={(sleepAfter) => change({ sleepAfter })}
        />
      </div>
      <Switch
        title={t("One browser engine for all apps", "محرك متصفح واحد لكل التطبيقات")}
        note={t(
          "Uses noticeably less memory. It keeps its own sign-ins, so you sign in to each app once more. Turning it off brings the old sign-ins back.",
          "يستهلك ذاكرة أقل بوضوح. له تسجيلات دخول خاصة به، لذا تسجّل الدخول في كل تطبيق مرة أخرى. وإيقافه يعيد التسجيلات القديمة.",
        )}
        on={prefs.sharedEngine}
        onChange={askEngine}
      />
      <p className="note">
        {t(
          "Turning an app off closes it and frees its memory. You stay signed in for next time. Colours and layout are added on top of the official websites, so a site update can undo parts of them. The Lamma chat layout gives chat apps the same list width, header and message shape, where they allow it.",
          "إيقاف تطبيق يغلقه ويحرر ذاكرته، وتبقى مسجّل الدخول للمرة القادمة. تُضاف الألوان والتخطيط فوق المواقع الرسمية، وقد يُلغي تحديث الموقع بعضها. يوحّد تخطيط محادثات Lamma عرض القائمة والرأس وشكل الرسائل حيثما يسمح التطبيق.",
        )}
      </p>
    </>
  );
}

/** Shown only where it can work. */
function AutoStart() {
  const { t } = useUi();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    startsWithWindows().then((now) => setOn(now ?? null), (error: unknown) => console.error("could not read the startup choice", error));
  }, []);
  if (on === null) return null;
  const set = (next: boolean) => {
    setOn(next);
    setStartsWithWindows(next).catch((error: unknown) => {
      console.error("could not change the startup choice", error);
      setOn(!next);
    });
  };
  return (
    <Switch
      title={t("Start with Windows", "البدء مع ويندوز")}
      note={t("Lamma waits next to the clock, without opening its window.", "ينتظر Lamma بجوار الساعة دون فتح نافذته.")}
      on={on}
      onChange={set}
    />
  );
}

function General({ updates }: { readonly updates: Updates }) {
  const { prefs, change, t } = useUi();
  return (
    <>
      <UpdateSettings updates={updates} />
      <AutoStart />
      <Switch
        title={t("Keep running when closed", "الاستمرار في العمل عند الإغلاق")}
        note={t(
          "Closing the window hides it next to the clock, so notifications keep coming. Quit from the icon there.",
          "إغلاق النافذة يخفيها بجوار الساعة فتستمر الإشعارات. للخروج استخدم الأيقونة هناك.",
        )}
        on={prefs.closeToTray}
        onChange={(closeToTray) => change({ closeToTray })}
      />
      <Switch
        title={t("Show the dock", "إظهار شريط التطبيقات")}
        note={t(
          "Ctrl+B switches it. From inside a web tab, press Ctrl+F6 first to return to Lamma.",
          "Ctrl+B للتبديل. من داخل تبويب ويب اضغط Ctrl+F6 أولًا للعودة إلى Lamma.",
        )}
        on={prefs.sidebar}
        onChange={(sidebar) => change({ sidebar })}
      />
      <Switch
        title={t("Ctrl+K inside apps too", "Ctrl+K داخل التطبيقات أيضًا")}
        note={t("Opens Lamma’s switcher. Off leaves the keys to sites that use them, such as Discord and Gmail.", "يفتح قائمة التنقل في Lamma. الإيقاف يترك المفتاحين للمواقع التي تستخدمهما مثل Discord وGmail.")}
        on={prefs.switcherInSites}
        onChange={(switcherInSites) => change({ switcherInSites })}
      />
      <div className="setting">
        <span className="what">
          <b>{t("Welcome steps", "خطوات الترحيب")}</b>
          <small>{t("Go through the first choices again. You stay signed in.", "راجع الاختيارات الأولى من جديد. تبقى مسجّل الدخول.")}</small>
        </span>
        <button type="button" className="secondary" onClick={() => change({ welcomed: false })}>
          {t("Show again", "إظهار مجددًا")}
        </button>
      </div>
      <p className="note">
        {t(
          "Web tabs are the official websites. Lamma adds its colours and font, reads only their address, page title and whether they loaded, and passes on their notifications without storing the text.",
          "تبويبات الويب هي المواقع الرسمية. يضيف Lamma ألوانه وخطه، ويقرأ عنوانها وعنوان الصفحة وحالة التحميل فقط، ويمرر إشعاراتها دون حفظ نصها.",
        )}
      </p>
    </>
  );
}

interface Props {
  readonly updates: Updates;
  readonly tab: SettingsTab;
  readonly onTab: (tab: SettingsTab) => void;
  readonly lock: LockState;
  readonly mail: MailAccounts;
  readonly onForgotten: Forgotten;
}

export function Settings({ tab, onTab, lock, mail, updates, onForgotten }: Props) {
  const { t } = useUi();
  const pages: Readonly<Record<SettingsTab, readonly [string, ReactNode]>> = {
    appearance: [t("Appearance", "المظهر"), <Appearance />],
    notifications: [t("Notifications", "الإشعارات"), <Notifications />],
    apps: [t("Apps", "التطبيقات"), <Apps mail={mail} onForgotten={onForgotten} />],
    security: [t("Security", "الأمان"), <Security lock={lock} />],
    general: [t("General", "عام"), <General updates={updates} />],
  };
  return (
    <>
      <Bar title="" />
      <section className="settings">
      <h1>{t("Settings", "الإعدادات")}</h1>
      <div className="tabs">
        {(Object.keys(pages) as SettingsTab[]).map((id) => (
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => onTab(id)}>
            {pages[id][0]}
          </button>
        ))}
      </div>
      <div>{pages[tab][1]}</div>
      </section>
    </>
  );
}
