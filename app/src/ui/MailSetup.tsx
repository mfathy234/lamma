/** Connects one account through the official way in. The person needs an ID from Google or Microsoft once. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { cancelConnecting, connectMail, mailProblem } from "../mail";
import { serviceOf, type TabId } from "../services";
import { useUi } from "./context";
import { Icon, Logo, useNames } from "./parts";

interface Props {
  readonly id: TabId;
  /** More than one account of this app; the layout is chosen for all of them. */
  readonly several: boolean;
  readonly onConnected: () => Promise<void>;
  /** Back to the website. */
  readonly onWebsite: () => void;
}

export function MailSetup({ id, several, onConnected, onWebsite }: Props) {
  const { t } = useUi();
  const name = useNames()(id);
  const service = serviceOf(id);
  const google = service === "gmail";
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [tenant, setTenant] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState("");
  const waits = useRef(false);
  // Leaving this page ends the wait for the browser.
  useEffect(() => () => void (waits.current && cancelConnecting().catch(() => undefined)), []);

  const connect = async (event: FormEvent) => {
    event.preventDefault();
    setWaiting(true);
    waits.current = true;
    setProblem("");
    try {
      await connectMail(id, { clientId, clientSecret, tenant });
      waits.current = false;
      await onConnected();
    } catch (error) {
      if (error !== "cancelled") setProblem(mailProblem(error, t));
    } finally {
      waits.current = false;
      setWaiting(false);
    }
  };
  const site = google ? "https://console.cloud.google.com/auth/clients" : "https://entra.microsoft.com";
  const steps = google
    ? [
        t("Open Google Cloud with this Gmail account and create a project.", "افتح Google Cloud بحساب Gmail هذا وأنشئ مشروعًا."),
        t("Turn on the Gmail API.", "فعّل Gmail API."),
        t("Set up the consent screen with the user type Personal. This cannot be changed later.", "أعدّ شاشة الموافقة بنوع المستخدم Personal. لا يمكن تغييره لاحقًا."),
        t("Under Data access, add the permission gmail.modify.", "ضمن Data access أضف الإذن gmail.modify."),
        t("Create an OAuth client of the type Desktop app.", "أنشئ عميل OAuth من نوع Desktop app."),
        t("Copy its client ID and secret into the fields below.", "انسخ المعرّف والرمز السري إلى الحقول أدناه."),
      ]
    : [
        t("Open Microsoft Entra, then App registrations, and register an app.", "افتح Microsoft Entra ثم App registrations وسجّل تطبيقًا."),
        service === "outlook"
          ? t("Allow personal Microsoft accounts.", "اسمح بالحسابات الشخصية من Microsoft.")
          : t("Your company may have to allow it. Ask before you use a work account.", "ربما يلزم أن تسمح به شركتك. اسأل قبل استخدام حساب العمل."),
        t("Add the redirect address http://localhost for mobile and desktop.", "أضف عنوان الإعادة http://localhost لتطبيقات الجوال وسطح المكتب."),
        t("Under API permissions, add the delegated Microsoft Graph permissions offline_access, User.Read, Mail.ReadWrite and Mail.Send.", "ضمن API permissions أضف أذونات Microsoft Graph المفوّضة offline_access وUser.Read وMail.ReadWrite وMail.Send."),
        t("Copy the application (client) ID into the field below.", "انسخ معرّف التطبيق إلى الحقل أدناه."),
      ];
  return (
    <div className="mailsetup">
      <div>
        <Logo id={id} />
        <h2>{t(`Connect ${name}`, `ربط ${name}`)}</h2>
        <p className="note">
          {t(
            "Lamma then shows this mail itself, without the website. You sign in in your browser; Lamma never sees your password. Mail is not saved on this computer, only an encrypted key.",
            "بعدها يعرض Lamma هذا البريد بنفسه دون الموقع. تسجّل الدخول في متصفحك ولا يرى Lamma كلمة مرورك. لا يُحفظ البريد على هذا الجهاز، بل مفتاح مشفّر فقط.",
          )}
        </p>
        <ol>{steps.map((step) => <li key={step}>{step}</li>)}</ol>
        <p>
          <a className="secondary linkbutton" href={site} target="_blank" rel="noreferrer">
            <Icon name="up" size={16} />
            {google ? t("Open Google Cloud", "فتح Google Cloud") : t("Open Microsoft Entra", "فتح Microsoft Entra")}
          </a>
        </p>
        <form onSubmit={(event) => void connect(event)}>
          <label>
            {t("Client ID", "معرّف العميل")}
            <input type="text" dir="ltr" required value={clientId} onChange={(event) => setClientId(event.target.value)} />
          </label>
          {google && (
            <label>
              {t("Client secret", "الرمز السري للعميل")}
              <input type="password" dir="ltr" autoComplete="off" required value={clientSecret} onChange={(event) => setClientSecret(event.target.value)} />
            </label>
          )}
          {service === "outlook-work" && (
            <label>
              {t("Directory (tenant) ID, if the app is for one company", "معرّف الدليل إن كان التطبيق لشركة واحدة")}
              <input type="text" dir="ltr" value={tenant} onChange={(event) => setTenant(event.target.value)} />
            </label>
          )}
          <div className="choices">
            <button type="submit" className="primary" disabled={waiting}>
              {waiting ? t("Waiting for your browser…", "بانتظار متصفحك…") : t("Sign in", "تسجيل الدخول")}
            </button>
            {waiting ? (
              <button type="button" className="secondary" onClick={() => void cancelConnecting()}>
                {t("Cancel", "إلغاء")}
              </button>
            ) : (
              <button type="button" className="quiet-button" onClick={onWebsite}>
                {several ? t("Use the website for all its accounts", "استخدام الموقع لكل حساباته") : t("Use the website instead", "استخدام الموقع بدلًا من ذلك")}
              </button>
            )}
          </div>
        </form>
        <p role="status" className="failed">{problem}</p>
      </div>
    </div>
  );
}
