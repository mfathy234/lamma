import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { launchApp, onHideMar3y, onOpenTab, onSwitcher, placeTab, setCloseToTray, setSiteStyles, setSwitcherKey, setTabsDark, showMar3y, type OpenTab } from "./bridge";
import { fontStack } from "./fonts";
import { lockNow, useLock } from "./lock";
import { useMailAccounts, wantsOurMail, type Drafts } from "./mail";
import { loadPrefs, openTabs, savePrefs, type Prefs } from "./prefs";
import { serviceOf, totalUnread, type Launcher, type TabId } from "./services";
import { siteStyles } from "./sites/css";
import { AddApps } from "./ui/AddApps";
import { BellMenu } from "./ui/BellMenu";
import { Controls } from "./ui/Controls";
import { UiContext, useUi, type Ui } from "./ui/context";
import { readPlace, sayMood } from "./mar3yLink";
import { LockScreen } from "./ui/LockScreen";
import { MailPage } from "./ui/MailPage";
import { MailSetup } from "./ui/MailSetup";
import { Switcher } from "./ui/Switcher";
import { useSleep } from "./useSleep";
import { Welcome } from "./ui/Welcome";
import { Home, moodFor, useNow } from "./ui/Home";
import { Bar, Icon, Logo, Offline, useNames } from "./ui/parts";
import { Settings, type SettingsTab } from "./ui/Settings";
import { Rail } from "./ui/Rail";
import { WebTabPage } from "./ui/WebTabPage";
import { useNotifications } from "./useNotifications";
import { useTabs } from "./useTabs";
import { useUpdate } from "./useUpdate";
import { UpdateNote } from "./ui/Update";

export type Page = "home" | "inbox" | "settings" | TabId;

const DARK = "(prefers-color-scheme: dark)";
const watchDark = (change: () => void) => {
  const media = window.matchMedia?.(DARK);
  media?.addEventListener("change", change);
  return () => media?.removeEventListener("change", change);
};
const watchOnline = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};

const NOTICE_FOR = 4000;
/** Until we know which mail accounts are ours, or their websites would open for a moment. */
const NOTHING: readonly OpenTab[] = [];

export function App() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const systemDark = useSyncExternalStore(watchDark, () => window.matchMedia?.(DARK).matches ?? false);
  const dark = prefs.mode === "system" ? systemDark : prefs.mode === "dark";
  const change = useCallback((next: Partial<Prefs>) => setPrefs((now) => ({ ...now, ...next })), []);
  const ui = useMemo<Ui>(
    () => ({ prefs, change, dark, t: (en, ar) => (prefs.language === "ar" ? ar : en) }),
    [prefs, change, dark],
  );

  useEffect(() => savePrefs(prefs), [prefs]);
  useEffect(() => {
    setCloseToTray(prefs.closeToTray).catch((error: unknown) => console.error("could not set closing", error));
  }, [prefs.closeToTray]);
  useEffect(() => {
    setTabsDark(dark).catch((error: unknown) => console.error("could not set the look of the web tabs", error));
  }, [dark]);
  useEffect(() => {
    setSwitcherKey(prefs.switcherInSites).catch((error: unknown) => console.error("could not set Ctrl+K", error));
  }, [prefs.switcherInSites]);
  const petOn = prefs.welcomed && prefs.mar3y && prefs.mar3yPlace === "screen";
  useEffect(() => {
    showMar3y(petOn, readPlace()).catch((error: unknown) => console.error("could not show Mar3y", error));
  }, [petOn]);
  useEffect(() => {
    const stop = onHideMar3y(() => change({ mar3y: false }));
    stop.catch((error: unknown) => console.error("could not follow Mar3y's menu", error));
    return () => void stop.then((unlisten) => unlisten()).catch(() => undefined);
  }, [change]);
  const { theme, looks, layouts, font, arabicFont } = prefs;
  useEffect(() => {
    setSiteStyles(siteStyles({ theme, looks, layouts }, dark), { latin: font, arabic: arabicFont }).catch((error: unknown) => console.error("could not style the websites", error));
  }, [theme, looks, layouts, dark, font, arabicFont]);
  useLayoutEffect(() => {
    document.documentElement.lang = prefs.language;
    document.documentElement.dir = prefs.language === "ar" ? "rtl" : "ltr";
    document.documentElement.style.setProperty("--font", fontStack(prefs.font, prefs.arabicFont));
    document.documentElement.style.setProperty("--icon", `${prefs.iconSize}px`);
    const look = document.body.dataset;
    look.theme = prefs.theme;
    look.mode = dark ? "dark" : "light";
    document.body.toggleAttribute("data-solid", prefs.solid);
    document.body.toggleAttribute("data-railless", !prefs.sidebar);
  }, [prefs, dark]);

  return (
    <UiContext value={ui}>
      <Shell />
    </UiContext>
  );
}

function Shell() {
  const { prefs, change, t } = useUi();
  const name = useNames();
  const { apps, accounts, order, language, welcomed } = prefs;
  const open = useMemo(
    () => (welcomed ? openTabs({ apps, accounts, order }) : []).map((id) => ({ id, name: name(id) })),
    // `name` only depends on these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apps, accounts, order, language, welcomed],
  );
  const { items, quiet, checkSharing } = useNotifications(prefs.notifications);
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine);
  const now = useNow();
  const lock = useLock();
  const updates = useUpdate(prefs.autoUpdate && welcomed);
  const [drafts] = useState<Drafts>(() => new Map());
  const [asked, setPage] = useState<Page>("home");
  const shownIds = useMemo(() => open.map(({ id }) => id), [open]);
  const mail = useMailAccounts(shownIds, prefs);
  const rests = useSleep(asked, now, prefs);
  const { tabs, broken, reload } = useTabs(mail.known ? open : NOTHING, { shared: prefs.sharedEngine, ours: mail.ours, rests });
  const [reconnecting, setReconnecting] = useState<TabId | null>(null);
  const [switching, setSwitching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("appearance");
  const [bellOpen, setBellOpen] = useState(false);
  const [notice, setNotice] = useState("");

  const go = useCallback((next: Page) => {
    setBellOpen(false);
    setSwitching(false);
    setAdding(false);
    setReconnecting(null);
    setPage(next);
  }, []);
  const closeBell = useCallback(() => setBellOpen(false), []);

  // After a reload of this interface, a web tab from before would still cover Home.
  useEffect(() => {
    placeTab(null).catch((error: unknown) => console.error("could not hide the web tabs", error));
  }, []);

  useEffect(checkSharing, [bellOpen, prefs.notifications, checkSharing]);

  useEffect(() => {
    const stop = onOpenTab(go);
    stop.catch((error: unknown) => console.error("could not follow notification clicks", error));
    return () => void stop.then((unlisten) => unlisten()).catch(() => undefined);
  }, [go]);

  const closeSwitcher = useCallback(() => setSwitching(false), []);
  useEffect(() => {
    const stop = onSwitcher(() => setSwitching((on) => !on));
    stop.catch((error: unknown) => console.error("could not follow Ctrl+K", error));
    return () => void stop.then((unlisten) => unlisten()).catch(() => undefined);
  }, []);

  useEffect(() => {
    const shortcuts: Readonly<Record<string, () => void>> = {
      b: () => change({ sidebar: !prefs.sidebar }),
      k: () => setSwitching((on) => !on),
      l: () => void lockNow().catch((error: unknown) => console.error("could not lock", error)),
    };
    const keys = (event: KeyboardEvent) => {
      const act = shortcuts[event.key.toLowerCase()];
      if (!act || !event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      act();
    };
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, [change, prefs.sidebar]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), NOTICE_FOR);
    return () => clearTimeout(timer);
  }, [notice]);

  const openAppSettings = () => {
    setSettingsTab("apps");
    go("settings");
  };
  const launch = (id: Launcher) =>
    void launchApp(id).then(
      () => setNotice(t(`Opening ${name(id)}`, `جارٍ فتح ${name(id)}`)),
      (error: unknown) => {
        console.error(`could not launch ${id}`, error);
        setNotice(t(`${name(id)} could not be opened`, `تعذّر فتح ${name(id)}`));
      },
    );

  /** An account left Lamma, so nothing written in its name may stay either. */
  const forgotten = async (id: TabId) => {
    [...drafts].filter(([, { now }]) => now.from === id).forEach(([key]) => drafts.delete(key));
    await mail.refresh();
  };

  // An alert can outlive its app, which may have been switched off since.
  const isOpen = (id: TabId) => tabs.some((tab) => tab.id === id);
  const page: Page = asked === "home" || asked === "settings" || (asked === "inbox" ? mail.ours.length > 0 : isOpen(asked)) ? asked : "home";
  const alerts = items.filter((item) => isOpen(item.id));
  const waiting = totalUnread(tabs) > 0;
  useLayoutEffect(() => void document.body.toggleAttribute("data-needs", waiting), [waiting]);

  const current = tabs.find((tab) => tab.id === page);
  const isOurs = current !== undefined && mail.ours.includes(current.id);
  const setup = reconnecting ?? (current && wantsOurMail(prefs, current.id) && !isOurs ? current.id : null);
  const mood = moodFor(now, alerts[0]?.at);
  useEffect(() => sayMood(mood), [mood]);
  // Nothing at all until we know, rather than a glimpse of what is locked.
  if (!lock) return null;
  if (lock.locked)
    return (
      <>
        <Controls quiet={quiet} bellOpen={false} />
        <LockScreen method={lock.method} />
      </>
    );
  if (!welcomed) {
    const finish = (next: Page) => {
      change({ welcomed: true });
      go(next);
    };
    return (
      <>
        <Controls quiet={quiet} bellOpen={false} />
        <Welcome onDone={finish} />
      </>
    );
  }
  const loading = current?.status === "opening" || current?.status === "reloading";
  return (
    <>
      <Controls quiet={quiet} bellOpen={bellOpen} onBell={() => setBellOpen((open) => !open)} />
      {bellOpen && (
        <BellMenu
          items={alerts}
          quiet={quiet}
          onOpen={go}
          onSettings={() => {
            setSettingsTab("notifications");
            go("settings");
          }}
          onClose={closeBell}
        />
      )}
      {prefs.sidebar && <Rail page={page} tabs={tabs} mood={loading ? "working" : mood} hasInbox={mail.ours.length > 0} onGo={go} onLaunch={launch} onAdd={() => setAdding(true)} />}
      {adding && <AddApps onMore={openAppSettings} onClose={() => setAdding(false)} />}
      {switching && <Switcher tabs={tabs} hasInbox={mail.ours.length > 0} onGo={go} onLaunch={launch} onClose={closeSwitcher} />}
      <main className={current || page === "inbox" ? "page-web" : `page-${page}`}>
        {broken && (
          <div className="banner" role="alert">
            <Icon name="offline" />
            {t("Lamma could not start its web tabs. Close it and open it again.", "تعذّر تشغيل تبويبات الويب. أغلق Lamma ثم افتحه مجددًا.")}
          </div>
        )}
        {!online && !current && <Offline />}
        {page === "home" && <UpdateNote updates={updates} />}
        {page === "home" && <Home tabs={tabs} alerts={alerts} now={now} onOpen={go} />}
        {page === "settings" && <Settings tab={settingsTab} onTab={setSettingsTab} lock={lock} mail={mail} updates={updates} onForgotten={forgotten} />}
        {page === "inbox" && !reconnecting && <MailPage ids={mail.ours} accounts={mail.accounts} drafts={drafts} onNotice={setNotice} onReconnect={setReconnecting} />}
        {setup && (
          <>
            <Bar title={<><Logo id={setup} /><span>{name(setup)}</span></>} />
            <MailSetup
              key={setup}
              id={setup}
              several={open.filter(({ id }) => serviceOf(id) === serviceOf(setup)).length > 1}
              onConnected={async () => {
                await mail.refresh();
                setReconnecting(null);
              }}
              onWebsite={() => {
                setReconnecting(null);
                change({ layouts: { ...prefs.layouts, [serviceOf(setup)]: "original" } });
              }}
            />
          </>
        )}
        {current && isOurs && !setup && <MailPage key={current.id} ids={[current.id]} accounts={mail.accounts} drafts={drafts} onNotice={setNotice} onReconnect={setReconnecting} />}
        {current && !isOurs && !setup && <WebTabPage key={current.id} tab={current} covered={bellOpen || switching || adding} onSearch={() => setSwitching(true)} online={online} onReload={reload} />}
      </main>
      <div id="notice" role="status">
        {notice}
      </div>
    </>
  );
}
