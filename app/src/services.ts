/** The services Lamma knows, and how each is connected. */
export const CHAT_TABS = ["whatsapp", "messenger", "instagram", "discord", "teams", "meet", "telegram"] as const;
export const MAIL_TABS = ["gmail", "outlook", "outlook-work", "yahoo", "icloud", "proton"] as const;
export const WEB_TABS = [...CHAT_TABS, ...MAIL_TABS] as const;
/** These open their own Windows app. */
export const LAUNCHERS = ["signal", "slack"] as const;

export type WebTab = (typeof WEB_TABS)[number];
export type Launcher = (typeof LAUNCHERS)[number];
export type ServiceId = WebTab | Launcher;
/** One open website: `gmail` is the first account there, `gmail_2` the second. Rust knows the same ids. */
export type TabId = WebTab | `${WebTab}_${number}`;

export const MOST_ACCOUNTS = 9;
export const tabId = (service: WebTab, account: number): TabId => (account === 1 ? service : `${service}_${account}`);
export const serviceOf = (id: TabId): WebTab => id.replace(/_\d+$/, "") as WebTab;
/** Whether something from outside is one of our ids. */
export const isTabId = (id: unknown): id is TabId =>
  typeof id === "string" && WEB_TABS.some((service) => id === service || (id.startsWith(`${service}_`) && /^[2-9]$/.test(id.slice(service.length + 1))));
export const accountOf = (id: TabId): number => Number(/_(\d+)$/.exec(id)?.[1] ?? 1);

export const isMail = (id: TabId): boolean => MAIL_TABS.some((mail) => mail === serviceOf(id));
/** Lamma can show the mail of these itself, through the official way in. */
const UNIFIED: readonly WebTab[] = ["gmail", "outlook", "outlook-work"];
export const canUnify = (id: WebTab): boolean => UNIFIED.includes(id);
/** These never put a number in their title, so zero means "unknown". */
const NO_COUNT: readonly WebTab[] = ["outlook", "outlook-work", "icloud", "meet"];
export const hidesCount = (id: TabId): boolean => NO_COUNT.includes(serviceOf(id));

/** What we can truthfully know about a web tab. It never means "signed in". */
export type PageState = "opening" | "open" | "failed";

export interface TabState {
  readonly id: TabId;
  readonly page: PageState;
  readonly unread: number;
  /** It plays sound right now. */
  readonly sound: boolean;
}

export const newTab = (id: TabId): TabState => ({ id, page: "opening", unread: 0, sound: false });

export const replaceTab = (tabs: readonly TabState[], next: TabState): readonly TabState[] =>
  tabs.some((tab) => tab.id === next.id) ? tabs.map((tab) => (tab.id === next.id ? next : tab)) : [...tabs, next];

/** Unread chats. Mail is left out: an inbox can hold thousands. */
export const totalUnread = (tabs: readonly TabState[]): number =>
  tabs.reduce((sum, tab) => (isMail(tab.id) ? sum : sum + tab.unread), 0);
