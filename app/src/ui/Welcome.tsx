/** The first choices, one at a time. Everything takes effect at once and can be changed in Settings. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { openTabs, type Prefs } from "../prefs";
import { CHAT_TABS, MAIL_TABS, canUnify, type TabId, type WebTab } from "../services";
import { canArrange } from "../sites/layout";
import { MARK } from "./artwork";
import { useUi } from "./context";
import { Icon, Logo, useNames, useServiceNames } from "./parts";
import { IconPicker, LanguagePicker, ModePicker, Switch, ThemePicker } from "./pickers";

function Apps() {
  const { prefs, change, t } = useUi();
  const name = useServiceNames();
  const group = (title: string, ids: readonly WebTab[]) => (
    <>
      <h3>{title}</h3>
      <div className="picks" role="group" aria-label={title}>
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            className="pick"
            aria-pressed={prefs.apps[id]}
            onClick={() => change({ apps: { ...prefs.apps, [id]: !prefs.apps[id] } })}
          >
            <Logo id={id} />
            {name(id)}
          </button>
        ))}
      </div>
    </>
  );
  return (
    <>
      {group(t("Chat", "المحادثات"), CHAT_TABS)}
      {group(t("Mail", "البريد"), MAIL_TABS)}
    </>
  );
}

function Habits() {
  const { prefs, change, t } = useUi();
  const chats = CHAT_TABS.filter(canArrange);
  const mails = MAIL_TABS.filter(canUnify);
  const unified = chats.every((id) => prefs.layouts[id] === "ours");
  const arrange = (on: boolean): Prefs["layouts"] =>
    chats.reduce((layouts, id) => ({ ...layouts, [id]: on ? "ours" : "original" }), prefs.layouts);
  return (
    <>
      <Switch
        title={t("Same layout for chats", "تخطيط واحد للمحادثات")}
        note={t(
          "WhatsApp, Messenger, Instagram, Discord and Telegram, as far as each allows. Settings has a switch per app.",
          "في WhatsApp وMessenger وInstagram وDiscord وTelegram بقدر ما يسمح كل منها. في الإعدادات خيار لكل تطبيق.",
        )}
        on={unified}
        onChange={(on) => change({ layouts: arrange(on) })}
      />
      <Switch
        title={t("One layout for mail", "تخطيط واحد للبريد")}
        note={t("Gmail and Outlook in one inbox by Lamma. Needs a one-time setup with Google and Microsoft.", "Gmail وOutlook في صندوق وارد واحد من Lamma. يحتاج إعدادًا لمرة واحدة لدى Google وMicrosoft.")}
        on={mails.every((id) => prefs.layouts[id] === "ours")}
        onChange={(on) => change({ layouts: mails.reduce((layouts, id) => ({ ...layouts, [id]: on ? "ours" : "original" }), prefs.layouts) })}
      />
      <Switch
        title={t("Windows notifications", "إشعارات ويندوز")}
        note={t("Paused by themselves while you share your screen.", "تتوقف تلقائيًا أثناء مشاركة الشاشة.")}
        on={prefs.notifications.on}
        onChange={(on) => change({ notifications: { ...prefs.notifications, on } })}
      />
      <Switch
        title={t("Keep running when closed", "الاستمرار في العمل عند الإغلاق")}
        note={t("Lamma waits next to the clock, so notifications keep coming.", "ينتظر Lamma بجوار الساعة فتستمر الإشعارات.")}
        on={prefs.closeToTray}
        onChange={(closeToTray) => change({ closeToTray })}
      />
      <Switch
        title={t("Mar3y the cat", "القط مرعي")}
        note={t("He keeps you company, and you can drag him anywhere.", "يؤنسك ويمكنك سحبه إلى أي مكان.")}
        on={prefs.mar3y}
        onChange={(mar3y) => change({ mar3y })}
      />
    </>
  );
}

function SignIn({ onOpen }: { readonly onOpen: (id: TabId) => void }) {
  const { prefs, t } = useUi();
  const name = useNames();
  const open = openTabs(prefs);
  if (!open.length) return <p className="intro">{t("You chose no apps yet. Settings has them all.", "لم تختر أي تطبيق بعد. تجدها كلها في الإعدادات.")}</p>;
  return (
    <div className="picks">
      {open.map((id) => (
        <button key={id} type="button" className="pick" onClick={() => onOpen(id)}>
          <Logo id={id} />
          {name(id)}
          <Icon name="next" size={14} />
        </button>
      ))}
    </div>
  );
}

interface Step {
  readonly title: string;
  readonly text: string;
  readonly body: ReactNode;
}

export function Welcome({ onDone }: { readonly onDone: (next: TabId | "home") => void }) {
  const { t } = useUi();
  const [at, setAt] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [at]);

  const steps: readonly Step[] = [
    {
      title: t("Welcome to Lamma", "أهلًا بك في Lamma"),
      text: t("All your chats and mail in one window. A few quick choices and you are in.", "كل محادثاتك وبريدك في نافذة واحدة. بضعة اختيارات سريعة وتبدأ."),
      body: <LanguagePicker />,
    },
    {
      title: t("Which apps do you use?", "ما التطبيقات التي تستخدمها؟"),
      text: t("Each open app uses memory, so choose only the ones you need. You can add more accounts later.", "كل تطبيق مفتوح يستهلك ذاكرة، فاختر ما تحتاجه فقط. يمكنك إضافة حسابات أخرى لاحقًا."),
      body: <Apps />,
    },
    {
      title: t("Choose your look", "اختر المظهر"),
      text: t("The websites take on the same colours where they can.", "تأخذ المواقع الألوان نفسها حيثما أمكن."),
      body: <><ThemePicker /><IconPicker /><ModePicker /></>,
    },
    {
      title: t("How should it work?", "كيف تفضّل أن يعمل؟"),
      text: t("All of this is in Settings too.", "كل هذا موجود في الإعدادات أيضًا."),
      body: <Habits />,
    },
    {
      title: t("Sign in to your apps", "سجّل الدخول إلى تطبيقاتك"),
      text: t("Start with any of them. You sign in on its own website, and Lamma never sees your password.", "ابدأ بأي منها. تسجّل الدخول في موقعه الرسمي، ولا يرى Lamma كلمة مرورك."),
      body: <SignIn onOpen={onDone} />,
    },
  ];
  const step = steps[at] as Step;
  const isLast = at === steps.length - 1;
  return (
    <main className="page-welcome">
      <header className="bar" data-tauri-drag-region />
      <div className="welcome">
        <div className="step" key={at}>
          {at === 0 && <span className="bigmark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: MARK }} />}
          <h1 ref={title} tabIndex={-1}>{step.title}</h1>
          <p className="intro">{step.text}</p>
          {step.body}
        </div>
      </div>
      <footer>
        <span className="steps" role="img" aria-label={t(`Step ${at + 1} of ${steps.length}`, `الخطوة ${at + 1} من ${steps.length}`)}>
          {steps.map((_, index) => <i key={index} data-done={index <= at || undefined} />)}
        </span>
        {!isLast && (
          <button type="button" className="quiet-button" onClick={() => onDone("home")}>
            {t("Skip", "تخطٍّ")}
          </button>
        )}
        {at > 0 && (
          <button type="button" className="secondary" onClick={() => setAt(at - 1)}>
            {t("Back", "رجوع")}
          </button>
        )}
        <button type="button" className="primary" onClick={() => (isLast ? onDone("home") : setAt(at + 1))}>
          {isLast ? t("Go to Home", "إلى الرئيسية") : t("Continue", "متابعة")}
        </button>
      </footer>
    </main>
  );
}
