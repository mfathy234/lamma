import { useEffect, useState } from "react";
import { appVersion } from "../bridge";
import type { Updates } from "../useUpdate";
import { useUi } from "./context";
import { Switch } from "./pickers";

function InstallButton({ updates }: { readonly updates: Updates }) {
  const { t } = useUi();
  const installing = updates.state === "installing";
  return (
    <button type="button" className="primary" disabled={installing} onClick={updates.install}>
      {installing ? t("Downloading…", "جارٍ التنزيل…") : t("Update and restart", "تحديث وإعادة التشغيل")}
    </button>
  );
}

function useWarning(updates: Updates) {
  const { t } = useUi();
  return updates.state === "refused"
    ? t("The update did not install. Your Lamma is unchanged; try again later.", "لم يُثبَّت التحديث. نسختك كما هي؛ حاول لاحقًا.")
    : t("Lamma closes and opens again. Finish calls and unsent mail first.", "سيُغلق Lamma ويُفتح من جديد. أنهِ المكالمات والرسائل غير المرسلة أولًا.");
}

/** On Home, when there is something new. */
export function UpdateNote({ updates }: { readonly updates: Updates }) {
  const { t } = useUi();
  const warning = useWarning(updates);
  const { release } = updates;
  if (!release || updates.later) return null;
  return (
    <section className="update" aria-label={t("New version", "إصدار جديد")}>
      <div className="what">
        <b>{t(`Lamma ${release.version} is ready`, `Lamma ${release.version} جاهز`)}</b>
        <small role="status">{warning}</small>
        {release.notes && (
          <details>
            <summary>{t("What changed", "ما الجديد")}</summary>
            <p>{release.notes}</p>
          </details>
        )}
      </div>
      <button type="button" className="secondary" disabled={updates.state === "installing"} onClick={updates.postpone}>
        {t("Later", "لاحقًا")}
      </button>
      <InstallButton updates={updates} />
    </section>
  );
}

/** In Settings, General. */
export function UpdateSettings({ updates }: { readonly updates: Updates }) {
  const { prefs, change, t } = useUi();
  const [version, setVersion] = useState("");
  const warning = useWarning(updates);
  const { release, state } = updates;
  useEffect(() => {
    appVersion().then(setVersion, (error: unknown) => console.error("could not read the version", error));
  }, []);
  const status = release
    ? `${t(`Version ${release.version} is ready.`, `الإصدار ${release.version} جاهز.`)} ${warning}`
    : state === "current"
      ? t("This is the newest version.", "هذا أحدث إصدار.")
      : state === "failed"
        ? t("Could not check. Look at your connection and try again.", "تعذّر التحقق. راجع اتصالك وحاول مجددًا.")
        : t("Updates come from Lamma’s page on GitHub.", "تأتي التحديثات من صفحة Lamma على GitHub.");
  return (
    <>
      <div className="setting">
        <span className="what">
          <b>{`Lamma ${version ?? ""}`}</b>
          <small role="status">{status}</small>
        </span>
        {release ? (
          <InstallButton updates={updates} />
        ) : (
          <button type="button" className="secondary" disabled={state === "checking"} onClick={updates.check}>
            {state === "checking" ? t("Checking…", "جارٍ التحقق…") : t("Check for updates", "التحقق من التحديثات")}
          </button>
        )}
      </div>
      <Switch
        title={t("Look for updates by itself", "البحث عن التحديثات تلقائيًا")}
        note={t("When Lamma starts and once a day. Nothing installs until you say so.", "عند بدء Lamma ومرة يوميًا. لا يُثبَّت شيء قبل موافقتك.")}
        on={prefs.autoUpdate}
        onChange={(autoUpdate) => change({ autoUpdate })}
      />
    </>
  );
}
