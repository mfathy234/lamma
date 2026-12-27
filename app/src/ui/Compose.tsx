import { useEffect, useRef, useState, type FormEvent } from "react";
import { mailProblem, sendMail, type MailAccount, type NewMail, type Writing } from "../mail";
import { useUi } from "./context";
import { Select } from "./Select";
import { useConfirm } from "./useConfirm";

interface Props {
  readonly writing: Writing;
  readonly onKeep: (writing: Writing) => void;
  readonly accounts: readonly MailAccount[];
  readonly onClose: () => void;
  readonly onSent: () => void;
}

export function Compose({ writing, onKeep, accounts, onClose, onSent }: Props) {
  const { t } = useUi();
  const confirm = useConfirm();
  const dialog = useRef<HTMLDialogElement>(null);
  const { start } = writing;
  const [mail, setMail] = useState(writing.now);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const body = useRef<HTMLTextAreaElement>(null);
  const answers = start.replyTo !== null;
  useEffect(() => {
    dialog.current?.showModal();
    // Opening a dialog puts the cursor in its first field; an answer already has those.
    if (answers) body.current?.focus();
  }, [answers]);
  const set = (next: Partial<NewMail>) => {
    const now = { ...mail, ...next };
    setMail(now);
    onKeep({ start, now, sending: false });
  };
  const title = start.replyTo ? t("Reply", "رد") : t("New mail", "رسالة جديدة");

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    // While it is being sent, coming back must not offer to send it again.
    onKeep({ start, now: mail, sending: true });
    const { from, ...draft } = mail;
    try {
      await sendMail(from, draft);
      onSent();
    } catch (error) {
      onKeep({ start, now: mail, sending: false });
      setProblem(mailProblem(error, t));
      setBusy(false);
    }
  };
  const leave = () => {
    if (busy) return;
    if (mail.text === start.text && mail.to === start.to && mail.cc === start.cc && mail.subject === start.subject) return onClose();
    const what = mail.subject || t("this mail", "هذه الرسالة");
    confirm.ask({
      title: t(`Discard “${what}”?`, `تجاهل «${what}»؟`),
      text: t("What you typed is not saved anywhere.", "ما كتبته غير محفوظ في أي مكان."),
      yes: t(`Discard “${what}”`, `تجاهل «${what}»`),
      act: onClose,
    });
  };
  return (
    <>
      <dialog ref={dialog} className="compose" aria-labelledby="compose" onCancel={(event) => { event.preventDefault(); leave(); }}>
        <h2 id="compose">{title}</h2>
        <form onSubmit={(event) => void send(event)}>
          {accounts.length > 1 && (
            <div className="field">
              <span>{t("From", "من")}</span>
              <Select
                label={t("From", "من")}
                value={mail.from}
                disabled={busy || answers}
                options={accounts.map(({ id, address }) => ({ value: id, label: address }))}
                onChange={(from) => set({ from })}
              />
            </div>
          )}
          <label>
            <span>{t("To", "إلى")}</span>
            <input type="text" dir="ltr" required disabled={busy} value={mail.to} onChange={(event) => set({ to: event.target.value })} />
          </label>
          <label>
            <span>{t("Cc", "نسخة")}</span>
            <input type="text" dir="ltr" disabled={busy} value={mail.cc} onChange={(event) => set({ cc: event.target.value })} />
          </label>
          <label>
            <span>{t("Subject", "الموضوع")}</span>
            <input type="text" dir="auto" disabled={busy} value={mail.subject} readOnly={start.replyTo !== null} onChange={(event) => set({ subject: event.target.value })} />
          </label>
          <textarea dir="auto" aria-label={t("Message", "الرسالة")} ref={body} disabled={busy} value={mail.text} onChange={(event) => set({ text: event.target.value })} />
          <div className="choices">
            <p role="status" className="failed">{problem}</p>
            <button type="button" className="secondary" disabled={busy} onClick={leave}>{t("Close", "إغلاق")}</button>
            <button type="submit" className="primary" disabled={busy}>{busy ? t("Sending…", "جارٍ الإرسال…") : t("Send", "إرسال")}</button>
          </div>
        </form>
      </dialog>
      {confirm.box}
    </>
  );
}
