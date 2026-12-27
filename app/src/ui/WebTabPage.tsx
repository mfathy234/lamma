import { useLayoutEffect, useRef, useState } from "react";
import { openTabInBrowser, placeTab } from "../bridge";
import { type TabId } from "../services";
import type { TabView } from "../useTabs";
import { useUi } from "./context";
import { Bar, Icon, Logo, Offline, useNames, useStatusText } from "./parts";

interface Props {
  readonly tab: TabView;
  /** Something of ours needs the space, so the page must step aside. */
  readonly covered: boolean;
  readonly online: boolean;
  readonly onReload: (id: TabId, restart: boolean) => Promise<void>;
  readonly onSearch: () => void;
}

const report = (error: unknown) => console.error("could not place the web tab", error);

/** Keeps the real page exactly over `frame`. It is a native view above our page, not part of it. */
function usePlacement(id: TabId, shown: boolean, layout: string) {
  const frame = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = frame.current;
    if (!shown || !node) {
      placeTab(null).catch(report);
      return;
    }
    const place = (focus: boolean) => {
      const { x, y, width, height } = node.getBoundingClientRect();
      placeTab({ id, rect: { x, y, width, height }, focus }).catch(report);
    };
    const resized = () => place(false);
    const observer = new ResizeObserver(resized);
    observer.observe(node);
    window.addEventListener("resize", resized);
    // Only when the person is in our interface: never pull the keyboard from another app.
    place(document.hasFocus());
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resized);
      placeTab(null).catch(report);
    };
  }, [id, shown, layout]);
  return frame;
}

export function WebTabPage({ tab, covered, online, onReload, onSearch }: Props) {
  const { prefs, t } = useUi();
  const name = useNames()(tab.id);
  const statusText = useStatusText();
  const [help, setHelp] = useState(false);
  const [problem, setProblem] = useState("");
  const { status } = tab;
  const loading = status === "opening" || status === "reloading";
  const failed = status === "failed";
  const frame = usePlacement(tab.id, !covered && !loading && !failed, `${prefs.sidebar} ${prefs.language} ${online}`);
  const rescue = failed || status === "slow" || help;

  const attempt = (work: Promise<void>, message: string) => {
    setProblem("");
    work.catch((error: unknown) => {
      console.error(message, error);
      setProblem(message);
    });
  };
  const reload = (restart: boolean) => {
    setHelp(false);
    attempt(onReload(tab.id, restart), t("The page could not be reloaded.", "تعذّرت إعادة تحميل الصفحة."));
  };

  const hint = () => {
    if (problem) return problem;
    if (loading)
      return t(
        "This is the official website. You sign in there; Lamma never sees your password or your messages.",
        "هذا هو الموقع الرسمي، وتسجّل الدخول فيه مباشرة. لا يرى Lamma كلمة مرورك ولا رسائلك.",
      );
    if (failed) return t("Check your internet connection, then reload.", "تحقق من اتصالك بالإنترنت ثم أعد التحميل.");
    if (status === "slow") return t("Taking longer than usual", "يستغرق وقتًا أطول من المعتاد");
    return "";
  };

  const reloadButton = (
    <button type="button" className={rescue && !help ? "primary" : "secondary"} onClick={() => reload(false)}>
      <Icon name="reload" size={16} />
      {t("Reload", "إعادة التحميل")}
    </button>
  );
  const again = t(`Goes back to the start page of ${name}. You stay signed in.`, `يعود إلى صفحة بداية ${name}. وتبقى مسجّل الدخول.`);
  const restartButton = (
    <button type="button" className="secondary" title={again} onClick={() => reload(true)}>
      {t("Start again", "البدء من جديد")}
    </button>
  );
  const more = t("More", "المزيد");
  const browserButton = (
    <button
      type="button"
      className="secondary"
      onClick={() => attempt(openTabInBrowser(tab.id), t("Your browser could not be opened.", "تعذّر فتح المتصفح."))}
    >
      <Icon name="up" size={16} />
      {t("Open in browser", "فتح في المتصفح")}
    </button>
  );

  return (
    <>
      <Bar
        title={
          <>
            <Logo id={tab.id} />
            <span>{name}</span>
            {status !== "open" && <small className={failed ? "failed" : undefined}>{statusText(status)}</small>}
            {!loading && !failed && <small role="status">{hint()}</small>}
          </>
        }
      >
        {!rescue && (
          <button type="button" className="goto" onClick={onSearch}>
            <Icon name="search" size={14} />
            <span>{t("Go to…", "انتقل إلى…")}</span>
            <kbd>Ctrl K</kbd>
          </button>
        )}
        {!loading && !failed && (
          <>
            {rescue && (
              <div className="actions">
                {reloadButton}
                {restartButton}
                {browserButton}
              </div>
            )}
            {status !== "slow" && (
              <button type="button" className="tool" aria-label={more} title={more} aria-expanded={help} onClick={() => setHelp(!help)}>
                <Icon name={help ? "close" : "more"} size={help ? 14 : 20} />
              </button>
            )}
          </>
        )}
      </Bar>
      {!online && <Offline />}
      {(loading || failed) && (
        <div className="wait" role="status">
          <Logo id={tab.id} />
          <h2>
            {failed
              ? t(`Couldn’t load ${name}`, `تعذّر تحميل ${name}`)
              : status === "opening"
                ? t(`Opening ${name}…`, `جارٍ فتح ${name}…`)
                : t(`Reloading ${name}…`, `جارٍ إعادة تحميل ${name}…`)}
          </h2>
          <p>{hint()}</p>
          {failed ? (
            <div className="choices">
              {reloadButton}
              {restartButton}
              {browserButton}
            </div>
          ) : (
            <div className="progress" />
          )}
        </div>
      )}
      {!loading && !failed && <div className="webview" ref={frame} />}
    </>
  );
}
