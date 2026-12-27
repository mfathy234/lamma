import { useEffect, useState } from "react";
import { mailProblem, readMail, saveAttachment, type Attachment, type Content, type MailAction, type Summary } from "../mail";
import type { TabId } from "../services";
import { moment, useUi } from "./context";
import { Icon } from "./parts";

/** Rust removed what could act. The frame may not run scripts either, and has no access to us. */
export function frameFor(html: string, pictures: boolean): string {
  const from = pictures ? "data: https: http:" : "data:";
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${from}; style-src 'unsafe-inline'"><style>body{margin:20px 24px;font:15px/1.55 "Segoe UI",sans-serif;color:#1b1f1e;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>${html}`;
}

const size = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

interface Props {
  readonly account: TabId;
  readonly mail: Summary;
  readonly onLoaded: () => void;
  readonly onAct: (action: MailAction) => void;
  readonly onReply: (content: Content) => void;
}

/** Give it a `key` per mail, so nothing of the previous one stays. */
export function MailReader({ account, mail, onLoaded, onAct, onReply }: Props) {
  const { prefs, t } = useUi();
  const [content, setContent] = useState<Content | null>(null);
  const [pictures, setPictures] = useState(false);
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    let disposed = false;
    readMail(account, mail.id, pictures).then(
      (next) => {
        if (disposed) return;
        setContent(next);
        if (!pictures) onLoaded();
      },
      (error: unknown) => !disposed && setProblem(mailProblem(error, t)),
    );
    return () => void (disposed = true);
    // Only another mail, or the wish to see pictures, loads again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, mail.id, pictures]);

  const save = (file: Attachment) => {
    setSaved(t(`Saving ${file.name}…`, `جارٍ حفظ ${file.name}…`));
    saveAttachment(account, mail.id, file.id).then(
      (name) => setSaved(t(`Saved to Downloads as ${name}`, `حُفظ في التنزيلات باسم ${name}`)),
      (error: unknown) => setSaved(mailProblem(error, t)),
    );
  };
  const tool = (icon: "archive" | "trash" | "unread", label: string, act: () => void) => (
    <button type="button" className="tool" aria-label={label} title={label} onClick={act}>
      <Icon name={icon} />
    </button>
  );
  const others = [...mail.to, ...(content?.cc ?? [])].map((one) => one.name).join(", ");
  return (
    <article className="reader">
      <header>
        <h2 dir="auto">{mail.subject || t("(No subject)", "(بلا موضوع)")}</h2>
        <div className="who">
          <span className="what">
            <b dir="auto">{mail.from.name}</b>
            <small dir="ltr">{mail.from.address}</small>
            {others && <small dir="auto">{t(`To ${others}`, `إلى ${others}`)}</small>}
          </span>
          <time>{moment(mail.at, prefs.language)}</time>
        </div>
        <div className="acts">
          <button type="button" className="primary" disabled={!content} onClick={() => content && onReply(content)}>
            <Icon name="reply" size={16} />
            {t("Reply", "رد")}
          </button>
          {tool("archive", t("Archive", "أرشفة"), () => onAct("archive"))}
          {tool("trash", t("Move to trash", "نقل إلى المهملات"), () => onAct("trash"))}
          {tool("unread", t("Mark as unread", "وضع علامة غير مقروء"), () => onAct("unread"))}
          {content?.blocked && (
            <button type="button" className="secondary" onClick={() => setPictures(true)} title={t("Loading them tells the sender you opened this mail.", "تحميلها يُعلم المرسل بأنك فتحت الرسالة.")}>
              {t("Show pictures", "عرض الصور")}
            </button>
          )}
        </div>
      </header>
      {problem ? (
        <p className="failed note" role="alert">{problem}</p>
      ) : !content ? (
        <div className="progress" role="status" aria-label={t("Loading", "جارٍ التحميل")} />
      ) : content.html !== null ? (
        <iframe title={mail.subject} sandbox="allow-popups" referrerPolicy="no-referrer" srcDoc={frameFor(content.html, pictures)} />
      ) : (
        <pre dir="auto">{content.text}</pre>
      )}
      {content && content.attachments.length > 0 && (
        <footer>
          {content.attachments.map((file) => (
            <button key={file.id} type="button" className="secondary" onClick={() => save(file)}>
              <Icon name="download" size={16} />
              <span dir="auto">{file.name}</span>
              <small dir="ltr">{size(file.size)}</small>
            </button>
          ))}
          <small role="status">{saved}</small>
        </footer>
      )}
    </article>
  );
}
