/** Mail that Lamma shows itself, in accounts the person connected. */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Prefs } from "./prefs";
import { canUnify, serviceOf, type TabId } from "./services";

export const FOLDERS = ["inbox", "sent", "trash"] as const;
export type Folder = (typeof FOLDERS)[number];
export type MailAction = "read" | "unread" | "archive" | "trash";

export interface Person {
  readonly name: string;
  readonly address: string;
}
export interface Summary {
  readonly id: string;
  readonly from: Person;
  readonly to: readonly Person[];
  readonly subject: string;
  readonly snippet: string;
  readonly at: number;
  readonly unread: boolean;
}
export interface MailPage {
  readonly items: readonly Summary[];
  readonly next: string | null;
}
export interface Attachment {
  readonly id: string;
  readonly name: string;
  readonly size: number;
}
export interface Content {
  readonly summary: Summary;
  readonly cc: readonly Person[];
  /** Where the sender wants answers, if not at their own address. */
  readonly replyTo: readonly Person[];
  readonly text: string;
  /** Rust already removed everything that could act. */
  readonly html: string | null;
  /** Pictures from the internet were left out. */
  readonly blocked: boolean;
  readonly attachments: readonly Attachment[];
}
export interface Draft {
  readonly to: string;
  readonly cc: string;
  readonly subject: string;
  readonly text: string;
  readonly replyTo: string | null;
}
export interface Registration {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly tenant: string;
}
export interface MailAccount {
  readonly id: TabId;
  readonly address: string;
}

const listAccounts = () => invoke<MailAccount[]>("mail_accounts");
export const connectMail = (id: TabId, registration: Registration) => invoke<void>("mail_connect", { id, registration });
export const cancelConnecting = () => invoke<void>("mail_cancel");
export const disconnectMail = (id: TabId) => invoke<void>("mail_disconnect", { id });
const watchMail = (ids: readonly TabId[]) => invoke<void>("mail_watch", { ids });
export const listMail = (id: TabId, folder: Folder, search: string, cursor: string | null) =>
  invoke<MailPage>("mail_list", { id, folder, search, cursor });
export const readMail = (id: TabId, message: string, pictures: boolean) =>
  invoke<Content>("mail_read", { id, message, pictures });
export const actOnMail = (id: TabId, message: string, action: MailAction) => invoke<void>("mail_act", { id, message, action });
export const sendMail = (id: TabId, draft: Draft) => invoke<void>("mail_send", { id, draft });
export const saveAttachment = (id: TabId, message: string, attachment: string) =>
  invoke<string>("mail_save_attachment", { id, message, attachment });
export const onNewMail = (listener: (id: TabId) => void) => listen<TabId>("mail-new", ({ payload }) => listener(payload));

/** Who an answer goes to. An answer to one's own mail goes to those it was sent to. */
export function answerTo({ summary, replyTo }: Pick<Content, "summary" | "replyTo">, own: string): string {
  const mine = summary.from.address.toLowerCase() === own.toLowerCase();
  const people = mine ? summary.to : replyTo.length ? replyTo : [summary.from];
  return people.map(({ address }) => address).join(", ");
}

export interface NewMail extends Draft {
  readonly from: TabId;
}
/** A mail being written. It outlives its window, which the lock or a notification can close. */
export interface Writing {
  readonly start: NewMail;
  readonly now: NewMail;
  readonly sending: boolean;
}
export type Drafts = Map<number, Writing>;

type Translate = (en: string, ar: string) => string;

/** What went wrong, in words. Rust sends the reason as one of a few codes. */
export function mailProblem(error: unknown, t: Translate): string {
  switch (error) {
    case "signed-out":
      return t("The sign-in has ended. Connect the account again.", "انتهى تسجيل الدخول. اربط الحساب من جديد.");
    case "offline":
      return t("The mail service could not be reached. Check your internet connection.", "تعذّر الوصول إلى خدمة البريد. تحقق من اتصالك بالإنترنت.");
    case "limited":
      return t("Too many requests. Wait a minute and try again.", "طلبات كثيرة. انتظر دقيقة ثم حاول مجددًا.");
    case "refused":
      return t("The mail service refused this. Your company may have to allow it.", "رفضت خدمة البريد هذا الطلب. ربما يلزم أن تسمح به شركتك.");
    case "bad-registration":
      return t("That client ID or secret is not right. Copy them again.", "المعرّف أو الرمز السري غير صحيح. انسخهما من جديد.");
    case "bad-address":
      return t("Check the addresses. Separate several with a comma.", "تحقق من العناوين. افصل بينها بفاصلة.");
    case "unsure":
      return t("The connection broke while sending. Look in Sent before you send it again.", "انقطع الاتصال أثناء الإرسال. راجع المُرسل قبل إعادة الإرسال.");
    case "gone":
      return t("This mail is no longer there.", "لم تعد هذه الرسالة موجودة.");
    default:
      return t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا.");
  }
}

/** Accounts whose mail the person wants in our layout. */
export const wantsOurMail = (prefs: Pick<Prefs, "layouts">, id: TabId): boolean =>
  canUnify(serviceOf(id)) && prefs.layouts[serviceOf(id)] === "ours";

export interface MailAccounts {
  readonly accounts: readonly MailAccount[];
  /** Those that Lamma shows itself, so their website stays closed. */
  readonly ours: readonly TabId[];
  readonly refresh: () => Promise<void>;
}

export function useMailAccounts(open: readonly TabId[], prefs: Pick<Prefs, "layouts">): MailAccounts & { readonly known: boolean } {
  const [accounts, setAccounts] = useState<readonly MailAccount[]>([]);
  const [known, setKnown] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setAccounts((await listAccounts()) ?? []);
    } catch (error) {
      console.error("could not list the mail accounts", error);
    } finally {
      setKnown(true);
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);
  const key = open.filter((id) => wantsOurMail(prefs, id) && accounts.some((account) => account.id === id)).join(" ");
  const ours = useMemo(() => key.split(" ").filter(Boolean) as TabId[], [key]);
  useEffect(() => {
    if (known) watchMail(ours).catch((error: unknown) => console.error("could not watch for new mail", error));
  }, [known, ours]);
  return { accounts, ours, refresh, known };
}
