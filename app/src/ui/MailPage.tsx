/** One layout for all mail: a list, the open mail, and nothing of the website. */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { FOLDERS, actOnMail, answerTo, listMail, mailProblem, onNewMail, type Content, type Drafts, type Folder, type MailAccount, type MailAction, type NewMail, type Summary } from "../mail";
import type { TabId } from "../services";
import { Compose } from "./Compose";
import { moment, useUi } from "./context";
import { MailReader } from "./MailReader";
import { Bar, Icon, Logo, useNames } from "./parts";
import { useConfirm } from "./useConfirm";

interface Item extends Summary {
  readonly account: TabId;
}
type Cursors = Readonly<Record<string, string | null>>;

const same = (a: Item, b: Item) => a.id === b.id && a.account === b.account;
const newestFirst = (items: readonly Item[]) => items.toSorted((a, b) => b.at - a.at);

/** Loads the accounts side by side; one that fails does not hide the others. */
function useMailList(ids: readonly TabId[], folder: Folder, search: string) {
  const { t } = useUi();
  const [items, setItems] = useState<readonly Item[]>([]);
  const [cursors, setCursors] = useState<Cursors>({});
  const [problems, setProblems] = useState<readonly { readonly id: TabId; readonly text: string; readonly signedOut: boolean }[]>([]);
  const [busy, setBusy] = useState(true);
  const turn = useRef(0);
  const key = ids.join(" ");

  const load = useCallback(
    async (from: Cursors | null) => {
      const mine = ++turn.current;
      const wanted = (key.split(" ").filter(Boolean) as TabId[]).filter((id) => !from || from[id]);
      setBusy(true);
      const pages = await Promise.allSettled(wanted.map((id) => listMail(id, folder, search, from?.[id] ?? null)));
      // Something newer was asked for in the meantime.
      if (mine !== turn.current) return;
      const found = pages.flatMap((page, i) =>
        page.status === "fulfilled" ? page.value.items.map((item): Item => ({ ...item, account: wanted[i] as TabId })) : [],
      );
      setItems((old) => newestFirst([...(from ? old.filter((item) => !found.some((other) => same(item, other))) : []), ...found]));
      setCursors((old) => ({
        ...(from ? old : {}),
        ...Object.fromEntries(pages.flatMap((page, i) => (page.status === "fulfilled" ? [[wanted[i], page.value.next]] : []))),
      }));
      setProblems(
        pages.flatMap((page, i) =>
          page.status === "rejected"
            ? [{ id: wanted[i] as TabId, text: mailProblem(page.reason, t), signedOut: page.reason === "signed-out" }]
            : [],
        ),
      );
      setBusy(false);
    },
    // `t` only changes the words of a problem.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, folder, search],
  );
  useEffect(() => {
    setItems([]);
    void load(null);
    return () => void turn.current++;
  }, [load]);
  useEffect(() => {
    const stop = onNewMail((id) => key.split(" ").includes(id) && void load(null));
    stop.catch((error: unknown) => console.error("could not follow new mail", error));
    return () => void stop.then((unlisten) => unlisten()).catch(() => undefined);
  }, [load, key]);
  const more = Object.values(cursors).some(Boolean) ? () => void load(cursors) : null;
  return { items, setItems, problems, busy, more, reload: () => void load(null) };
}

interface Props {
  /** One account, or all of them for the shared inbox. */
  readonly ids: readonly TabId[];
  readonly accounts: readonly MailAccount[];
  /** What is being written, kept outside this page. */
  readonly drafts: Drafts;
  readonly onNotice: (text: string) => void;
  readonly onReconnect: (id: TabId) => void;
}

export function MailPage({ ids, accounts, drafts, onNotice, onReconnect }: Props) {
  const { prefs, t } = useUi();
  const name = useNames();
  const confirm = useConfirm();
  const [folder, setFolder] = useState<Folder>("inbox");
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<Item | null>(null);
  const waiting = () => [...drafts].find(([, { now, sending }]) => !sending && ids.includes(now.from))?.[0] ?? null;
  const [writing, setWriting] = useState<number | null>(waiting);
  const draft = writing === null ? undefined : drafts.get(writing);
  const write = (start: NewMail) => {
    const key = Math.max(0, ...drafts.keys()) + 1;
    drafts.set(key, { start, now: start, sending: false });
    setWriting(key);
  };
  const finish = (key: number) => {
    drafts.delete(key);
    setWriting(waiting());
  };
  const { items, setItems, problems, busy, more, reload } = useMailList(ids, folder, search);
  const folders: Readonly<Record<Folder, string>> = { inbox: t("Inbox", "الوارد"), sent: t("Sent", "المُرسل"), trash: t("Trash", "المهملات") };
  const mine = accounts.filter(({ id }) => ids.includes(id));
  const single = ids.length === 1 ? ids[0] : undefined;

  const act = async (item: Item, action: MailAction) => {
    const before = items;
    const leaves = action === "archive" || action === "trash";
    setItems((all) =>
      leaves ? all.filter((other) => !same(other, item)) : all.map((other) => (same(other, item) ? { ...other, unread: action === "unread" } : other)),
    );
    if (leaves || action === "unread") setChosen(null);
    try {
      await actOnMail(item.account, item.id, action);
      if (leaves) onNotice(action === "archive" ? t("Archived", "تمت الأرشفة") : t("Moved to trash", "نُقلت إلى المهملات"));
    } catch (error) {
      setItems(before);
      onNotice(mailProblem(error, t));
    }
  };
  const ask = (item: Item, action: MailAction) => {
    if (action !== "trash") return void act(item, action);
    const what = item.subject || t("(No subject)", "(بلا موضوع)");
    confirm.ask({
      title: t(`Move “${what}” to trash?`, `نقل «${what}» إلى المهملات؟`),
      text: t(`From ${item.from.name}. Your mail service empties the trash after a while.`, `من ${item.from.name}. تُفرغ خدمة البريد المهملات بعد فترة.`),
      yes: t(`Move “${what}” to trash`, `نقل «${what}» إلى المهملات`),
      act: () => void act(item, action),
    });
  };
  const open = (item: Item) => {
    setChosen(item);
  };
  const reply = (item: Item, content: Content) => {
    const { subject } = content.summary;
    const own = accounts.find(({ id }) => id === item.account)?.address ?? "";
    const title = /^re:/i.test(subject) ? subject : `Re: ${subject}`;
    write({ from: item.account, to: answerTo(content, own), cc: "", subject: title, text: "", replyTo: item.id });
  };
  const find = (event: FormEvent) => {
    event.preventDefault();
    setChosen(null);
    setSearch(typed.trim());
  };
  const empty = search ? t("Nothing found.", "لا توجد نتائج.") : t("No mail here.", "لا يوجد بريد هنا.");
  const compose = () => {
    const from = mine[0]?.id;
    if (from) write({ from, to: "", cc: "", subject: "", text: "", replyTo: null });
  };
  return (
    <>
      <Bar title={<>{single ? <Logo id={single} /> : <Icon name="tray" size={20} />}<span>{single ? name(single) : t("Inbox", "الوارد")}</span></>}>
        <form role="search" onSubmit={find}>
          <input type="search" aria-label={t("Search mail", "البحث في البريد")} placeholder={t("Search mail", "البحث في البريد")} value={typed}
            onChange={(event) => { setTyped(event.target.value); if (!event.target.value) setSearch(""); }} />
        </form>
        <button type="button" className="tool" aria-label={t("Check for new mail", "التحقق من البريد الجديد")} title={t("Check for new mail", "التحقق من البريد الجديد")} onClick={reload}>
          <Icon name="reload" />
        </button>
        <button type="button" className="primary" onClick={compose}>
          <Icon name="write" size={16} />
          {t("New mail", "رسالة جديدة")}
        </button>
      </Bar>
      <div className="mail">
        <section className="maillist" aria-label={t("Mails", "الرسائل")}>
          <div className="segment" role="group" aria-label={t("Folder", "المجلد")}>
            {FOLDERS.map((id) => (
              <button key={id} type="button" aria-pressed={folder === id && !search} onClick={() => { setTyped(""); setSearch(""); setChosen(null); setFolder(id); }}>
                {folders[id]}
              </button>
            ))}
          </div>
          {problems.map(({ id, text, signedOut }) => (
            <div key={id} className="banner" role="alert">
              <span><b>{name(id)}</b> {text}</span>
              {signedOut && <button type="button" className="secondary" onClick={() => onReconnect(id)}>{t(`Connect ${name(id)}`, `ربط ${name(id)}`)}</button>}
            </div>
          ))}
          {busy && <div className="progress" role="status" aria-label={t("Loading", "جارٍ التحميل")} />}
          <div className="items">
            {items.map((item) => (
              <button key={`${item.account} ${item.id}`} type="button" className={item.unread ? "item fresh" : "item"} aria-current={chosen && same(chosen, item) ? "true" : undefined} onClick={() => open(item)}>
                <span className="line">
                  {!single && <Logo id={item.account} />}
                  <b dir="auto">{folder === "sent" && !search ? item.to.map((one) => one.name).join(", ") : item.from.name}</b>
                  <time>{moment(item.at, prefs.language)}</time>
                </span>
                <span className="subject" dir="auto">{item.subject || t("(No subject)", "(بلا موضوع)")}</span>
                <small dir="auto">{item.snippet}</small>
              </button>
            ))}
            {!busy && !items.length && !problems.length && <p className="note">{empty}</p>}
            {more && !busy && <button type="button" className="quiet-button" onClick={more}>{t("Load more", "تحميل المزيد")}</button>}
          </div>
        </section>
        {chosen ? (
          <MailReader key={`${chosen.account} ${chosen.id}`} account={chosen.account} mail={chosen} onLoaded={() => chosen.unread && void act(chosen, "read")} onAct={(action) => ask(chosen, action)} onReply={(content) => reply(chosen, content)} />
        ) : (
          <div className="reader none"><p className="note">{t("Choose a mail to read it.", "اختر رسالة لقراءتها.")}</p></div>
        )}
      </div>
      {writing !== null && draft && (
        <Compose key={writing} writing={draft} accounts={mine} onKeep={(next) => drafts.set(writing, next)} onClose={() => finish(writing)}
          onSent={() => { finish(writing); onNotice(t("Sent", "تم الإرسال")); }} />
      )}
      {confirm.box}
    </>
  );
}
