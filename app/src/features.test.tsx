import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TabState } from "./services";

type Answer = (args: Record<string, unknown>) => unknown;
const core = vi.hoisted(() => ({
  calls: [] as { command: string; args: unknown }[],
  listeners: new Map<string, (event: { payload: unknown }) => void>(),
  answers: {} as Record<string, unknown>,
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (command: string, args: Record<string, unknown>) => {
    core.calls.push({ command, args });
    const answer = core.answers[command];
    return typeof answer === "function" ? (answer as Answer)(args) : answer;
  },
}));
vi.mock("@tauri-apps/api/event", () => ({
  listen: async (name: string, listener: (event: { payload: unknown }) => void) => {
    core.listeners.set(name, listener);
    return () => core.listeners.delete(name);
  },
}));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ minimize: async () => {}, toggleMaximize: async () => {}, close: async () => {} }),
}));

const { App } = await import("./App");
const MINUTE = 60_000;
const refuse = (code: string) => () => { throw code; };
const tab = (id: TabState["id"], page: TabState["page"], sound = false): TabState => ({ id, page, unread: 0, sound });
const settle = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const emit = (name: string, payload: unknown) => act(async () => core.listeners.get(name)?.({ payload }));
const last = (command: string) => core.calls.findLast((call) => call.command === command)?.args as Record<string, unknown> | undefined;
const all = (command: string) => core.calls.filter((call) => call.command === command);
const openIds = () => (last("set_open_tabs") as unknown as { tabs: { id: string }[] }).tabs.map(({ id }) => id);
const store = (prefs: object) => localStorage.setItem("centralchat.prefs", JSON.stringify({ look: 2, offer: 1, welcomed: true, ...prefs }));
const only = (...ids: string[]) => Object.fromEntries(["whatsapp", "messenger", "instagram", "discord", "teams", "meet", "telegram", "gmail", "outlook"].map((id) => [id, ids.includes(id)]));
const start = async () => { render(<App />); await settle(); };
const press = async (name: string | RegExp) => { fireEvent.click(screen.getByRole("button", { name })); await settle(); };
const choose = async (label: string, option: string | RegExp) => {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(within(screen.getByRole("listbox", { hidden: true })).getByText(option));
  await settle();
};
const rail = () => within(screen.getByRole("navigation"));
const visit = async (name: RegExp) => { fireEvent.click(rail().getByRole("button", { name })); await settle(); };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  localStorage.clear();
  store({});
  core.calls.length = 0;
  core.answers = { tab_states: [], sharing_app: null };
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("the dock", () => {
  const names = () => [...document.querySelectorAll<HTMLElement>("nav [data-item]")].map((node) => node.dataset.item);
  const saved = () => JSON.parse(localStorage.getItem("centralchat.prefs") ?? "{}") as { order: string[]; offer: number };
  const box = (top: number) => ({ top, height: 40, bottom: top + 40, left: 0, right: 80, width: 80, x: 0, y: top, toJSON() {} });
  const lay = () => [...document.querySelectorAll("nav [data-item]")].forEach((node, i) => { node.getBoundingClientRect = () => box(i * 42); });
  const list = () => document.querySelector("nav .apps") as HTMLElement;

  beforeEach(() => store({ apps: only("whatsapp", "discord", "gmail") }));

  it("takes the order an app is dragged to, without opening it", async () => {
    await start();
    expect(names()).toEqual(["whatsapp", "discord", "gmail", "signal", "slack"]);
    lay();
    list().setPointerCapture = () => {};
    list().getBoundingClientRect = () => ({ ...box(-500), height: 2000, bottom: 1500 });
    const gmail = document.querySelector('[data-item="gmail"]') as Element;
    fireEvent.pointerDown(gmail, { button: 0, clientY: 100 });
    fireEvent.pointerMove(gmail, { buttons: 1, clientY: 5 });
    fireEvent.pointerUp(gmail);
    fireEvent.click(gmail);
    await settle();
    expect(names()).toEqual(["gmail", "whatsapp", "discord", "signal", "slack"]);
    expect(openIds()).toEqual(["gmail", "whatsapp", "discord"]);
    expect(gmail.getAttribute("aria-current")).toBeNull();
    expect(saved().order[0]).toBe("gmail");
  });

  it("still opens an app on a click that slips a little", async () => {
    await start();
    lay();
    const discord = document.querySelector('[data-item="discord"]') as Element;
    fireEvent.pointerDown(discord, { button: 0, clientY: 60 });
    fireEvent.pointerMove(discord, { buttons: 1, clientY: 63 });
    fireEvent.pointerUp(discord);
    fireEvent.click(discord);
    await settle();
    expect(names()[1]).toBe("discord");
    expect(discord.getAttribute("aria-current")).toBeTruthy();
  });

  it("forgets a press whose release it never saw", async () => {
    await start();
    lay();
    list().setPointerCapture = () => {};
    const discord = document.querySelector('[data-item="discord"]') as Element;
    fireEvent.pointerDown(discord, { button: 0, clientY: 60 });
    fireEvent.pointerMove(discord, { buttons: 0, clientY: 5 });
    fireEvent.pointerUp(discord);
    await settle();
    expect(names().slice(0, 2)).toEqual(["whatsapp", "discord"]);
  });

  it("keeps the place of a hidden app while others move", async () => {
    store({ apps: only("whatsapp", "gmail"), order: ["gmail", "discord", "whatsapp"] });
    await start();
    fireEvent.keyDown(document.querySelector('[data-item="signal"]') as Element, { key: "ArrowUp", altKey: true });
    await settle();
    expect(saved().order).toEqual(["gmail", "discord", "signal", "whatsapp", "slack"]);
    expect(screen.getByText("Signal: place 2 of 4")).toBeTruthy();
  });

  it("moves an app with Alt and the arrow keys, and stops at the end", async () => {
    await start();
    const discord = () => document.querySelector('[data-item="discord"]') as Element;
    fireEvent.keyDown(discord(), { key: "ArrowUp", altKey: true });
    fireEvent.keyDown(discord(), { key: "ArrowUp", altKey: true });
    await settle();
    expect(names().slice(0, 2)).toEqual(["discord", "whatsapp"]);
  });

  it("shows Telegram once to people who never saw it, and respects a later no", async () => {
    store({ apps: { telegram: false }, offer: 0 });
    await start();
    expect(openIds()).toContain("telegram");
    cleanup();
    store({ apps: { telegram: false } });
    await start();
    expect(openIds()).not.toContain("telegram");
  });

  it("adds and removes apps from a picker, and leads to their settings", async () => {
    await start();
    await press("Add or remove apps");
    const picker = within(screen.getByRole("dialog", { name: "Apps in your dock" }));
    const before = openIds().includes("meet");
    fireEvent.click(picker.getByRole("button", { name: "Meet" }));
    await settle();
    expect(openIds().includes("meet")).toBe(!before);
    fireEvent.click(picker.getByRole("button", { name: "Meet" }));
    await settle();
    expect(openIds().includes("meet")).toBe(before);
    fireEvent.click(picker.getByRole("button", { name: /Accounts, looks/ }));
    await settle();
    expect(screen.queryByRole("dialog", { name: "Apps in your dock" })).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Show Meet" })).toBeTruthy();
  });

  it("asks before every app moves to another browser", async () => {
    store({ sharedEngine: false });
    await start();
    await press("Settings");
    await press("Apps");
    const toggle = () => screen.getByRole("checkbox", { name: /One browser engine/ }) as HTMLInputElement;
    fireEvent.click(toggle());
    await settle();
    expect(screen.getByText(/ask you to sign in again/)).toBeTruthy();
    await press("Cancel");
    expect(last("set_open_tabs")).toMatchObject({ shared: false });
    fireEvent.click(toggle());
    await press("Use one shared browser");
    expect(last("set_open_tabs")).toMatchObject({ shared: true });
  });
});

describe("icon size", () => {
  it("follows the slider, is kept, and can be reset", async () => {
    await start();
    await press("Settings");
    const icon = () => document.documentElement.style.getPropertyValue("--icon");
    fireEvent.change(screen.getByLabelText(/^Icon size/), { target: { value: "52" } });
    await settle();
    expect(icon()).toBe("52px");
    expect(JSON.parse(localStorage.getItem("centralchat.prefs") ?? "{}")).toMatchObject({ iconSize: 52 });
    await press("Reset");
    expect(icon()).toBe("36px");
  });

  it.each([[500, "64px"], [-3, "24px"], ["big", "36px"]])("makes %j safe", async (iconSize, expected) => {
    store({ iconSize });
    await start();
    expect(document.documentElement.style.getPropertyValue("--icon")).toBe(expected);
  });
});

describe("our dropdown", () => {
  it("works with the keyboard alone and closes without a choice", async () => {
    await start();
    await press("Settings");
    await press("Apps");
    const look = screen.getByLabelText("Look of Discord");
    fireEvent.keyDown(look, { key: "ArrowDown" });
    fireEvent.keyDown(look, { key: "End" });
    fireEvent.keyDown(look, { key: "Escape" });
    await settle();
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(look.textContent).toBe("Match Lamma");
    fireEvent.keyDown(look, { key: "Enter" });
    fireEvent.keyDown(look, { key: "a" });
    fireEvent.keyDown(look, { key: "u" });
    fireEvent.keyDown(look, { key: "Enter" });
    await settle();
    expect(look.textContent).toBe("Aurora");
  });
});

describe("sleep", () => {
  beforeEach(() => store({ apps: only("whatsapp", "discord"), sleeps: { discord: true }, sleepAfter: 15 }));

  it("starts asleep, wakes when opened, and closes again only after a while", async () => {
    await start();
    expect(openIds()).toEqual(["whatsapp"]);
    await visit(/^Discord · Asleep/);
    expect(openIds()).toEqual(["whatsapp", "discord"]);
    await visit(/^Home/);
    await settle(14 * MINUTE);
    expect(openIds()).toEqual(["whatsapp", "discord"]);
    await settle(2 * MINUTE);
    expect(openIds()).toEqual(["whatsapp"]);
  });

  it("never closes a tab in the middle of a call", async () => {
    await start();
    await visit(/^Discord/);
    await emit("tab-state", tab("discord", "open", true));
    await visit(/^Home/);
    await settle(40 * MINUTE);
    expect(openIds()).toContain("discord");
    await emit("tab-state", tab("discord", "open"));
    await settle(14 * MINUTE);
    expect(openIds(), "a pause in the call").toContain("discord");
    await settle(2 * MINUTE);
    expect(openIds()).not.toContain("discord");
  });
});

describe("quick switcher", () => {
  it("goes where the letters lead, and also opens from inside a website", async () => {
    await start();
    fireEvent.keyDown(document, { key: "k", ctrlKey: true });
    const input = screen.getByRole("combobox", { name: "" });
    fireEvent.change(input, { target: { value: "disc" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await settle();
    expect(rail().getByRole("button", { name: /^Discord/ }).getAttribute("aria-current")).toBe("page");
    await emit("switcher", null);
    expect(screen.getByRole("dialog", { name: "Go to" })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Go to" })).toBeNull();
  });
});

describe("app lock", () => {
  it("shows nothing until Rust says it may, then asks for the PIN", async () => {
    core.answers.lock_state = { locked: true, method: "pin", after: 5 };
    core.answers.unlock = refuse("wrong");
    await start();
    expect(screen.getByRole("heading").textContent).toBe("Lamma is locked");
    expect(screen.queryByRole("navigation")).toBeNull();
    fireEvent.change(screen.getByLabelText("PIN"), { target: { value: "1234" } });
    await press("Unlock");
    expect(last("unlock")).toEqual({ pin: "1234" });
    expect(screen.getByText("That was not right. Try again.")).toBeTruthy();
    await emit("lock-state", { locked: false, method: "pin", after: 5 });
    expect(screen.getByRole("navigation")).toBeTruthy();
  });

  it("asks for the PIN before it waits longer", async () => {
    core.answers.lock_state = { locked: false, method: "pin", after: 5 };
    await start();
    await press("Settings");
    await press("Security");
    await choose("Lock when I am away for", "1 min");
    await settle();
    expect(last("set_lock_after")).toEqual({ minutes: 1, proof: null });
    await choose("Lock when I am away for", "Never");
    expect(all("set_lock_after")).toHaveLength(1);
    fireEvent.change(screen.getByLabelText("Current PIN"), { target: { value: "4821" } });
    await press("Change the time");
    expect(last("set_lock_after")).toEqual({ minutes: 0, proof: "4821" });
  });

  it("stays closed when the lock cannot be read", async () => {
    core.answers.lock_state = refuse("failed");
    await start();
    expect(screen.getByRole("heading").textContent).toBe("Lamma is locked");
  });

  it("sets a PIN only when both entries agree", async () => {
    await start();
    await press("Settings");
    await press("Security");
    await press("PIN");
    fireEvent.change(screen.getByLabelText("New PIN"), { target: { value: "4821" } });
    fireEvent.change(screen.getByLabelText("New PIN again"), { target: { value: "4822" } });
    await press("Use PIN");
    expect(last("set_lock")).toBeUndefined();
    fireEvent.change(screen.getByLabelText("New PIN again"), { target: { value: "4821" } });
    await press("Use PIN");
    expect(last("set_lock")).toEqual({ method: "pin", pin: "4821", proof: null });
  });
});

describe("notifications", () => {
  it("snoozes one app and keeps quiet hours", async () => {
    await start();
    await press("Settings");
    fireEvent.click(document.querySelectorAll(".tabs button")[1] as Element);
    fireEvent.click(screen.getByRole("checkbox", { name: /Quiet hours/ }));
    await choose("From", /9:30.PM|21:30/);
    await choose("Snooze WhatsApp", "For 1 hour");
    await settle();
    const { rules } = last("set_notification_rules") as { rules: { quietHours: unknown; apps: Record<string, { until: number | null }> } };
    expect(rules.quietHours).toEqual({ on: true, from: 1290, to: 420 });
    expect(rules.apps.whatsapp?.until).toBe(Date.now() + 60 * MINUTE);
    expect(rules.apps.discord?.until).toBeNull();
  });
});

describe("Lamma mail", () => {
  const mail = (id: string, subject: string, at: number, unread = false) => ({
    id, subject, at, unread, snippet: "", from: { name: "Mona", address: "mona@a.example" }, to: [],
  });
  const inbox: Answer = ({ id }) => ({ next: null, items: id === "gmail" ? [mail("1", "Old", 1_000, true)] : [mail("2", "New", 2_000)] });
  beforeEach(() => {
    store({ apps: only("gmail", "outlook"), layouts: { gmail: "ours", outlook: "ours" } });
    core.answers.mail_accounts = [{ id: "gmail", address: "me@g.example" }, { id: "outlook", address: "me@o.example" }];
    core.answers.mail_list = inbox;
    core.answers.mail_read = ({ message }: Record<string, unknown>) => ({
      summary: mail(String(message), "Old", 1_000), cc: [], replyTo: [], text: "", html: "<p>Hi</p>", blocked: true, attachments: [{ id: "0", name: "a.pdf", size: 5000 }],
    });
  });
  const subjects = () => [...document.querySelectorAll(".subject")].map((node) => node.textContent);

  it("keeps the websites closed and shows all accounts in one inbox, newest first", async () => {
    await start();
    expect(all("set_open_tabs").every(({ args }) => (args as { tabs: unknown[] }).tabs.length === 0)).toBe(true);
    expect(last("mail_watch")).toEqual({ ids: ["gmail", "outlook"] });
    await visit(/^Inbox/);
    expect(subjects()).toEqual(["New", "Old"]);
  });

  it("opens a mail in a frame that can do nothing, without pictures at first", async () => {
    await start();
    await visit(/^Gmail/);
    await press(/Old/);
    const frame = document.querySelector("iframe") as HTMLIFrameElement;
    expect(frame.getAttribute("sandbox")).toBe("allow-popups");
    expect(last("mail_act")).toEqual({ id: "gmail", message: "1", action: "read" });
    expect(last("mail_read")).toEqual({ id: "gmail", message: "1", pictures: false });
    await press("Show pictures");
    expect(last("mail_read")).toEqual({ id: "gmail", message: "1", pictures: true });
  });

  it("keeps a mail unread when it could not be opened", async () => {
    core.answers.mail_read = refuse("offline");
    await start();
    await visit(/^Gmail/);
    await press(/Old/);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(last("mail_act")).toBeUndefined();
  });

  it("asks by name before moving a mail to the trash, and puts it back when that fails", async () => {
    await start();
    await visit(/^Gmail/);
    await press(/Old/);
    core.answers.mail_act = refuse("offline");
    await press("Move to trash");
    expect(last("mail_act")).toMatchObject({ action: "read" });
    expect(screen.getByText("Move “Old” to trash?")).toBeTruthy();
    await press("Move “Old” to trash");
    expect(last("mail_act")).toEqual({ id: "gmail", message: "1", action: "trash" });
    expect(subjects()).toEqual(["Old"]);
  });

  it("answers in the same conversation, and never sends twice by itself", async () => {
    await start();
    await visit(/^Gmail/);
    await press(/Old/);
    await press("Reply");
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Thanks" } });
    core.answers.mail_send = refuse("unsure");
    await press("Send");
    expect(last("mail_send")).toEqual({ id: "gmail", draft: { to: "mona@a.example", cc: "", subject: "Re: Old", text: "Thanks", replyTo: "1" } });
    expect(screen.getByText(/Look in Sent before you send it again/)).toBeTruthy();
    expect(all("mail_send")).toHaveLength(1);
    fireEvent.click(within(screen.getByRole("dialog", { name: "Reply" })).getByRole("button", { name: "Close" }));
    expect(screen.getByText("Discard “Re: Old”?")).toBeTruthy();
  });

  it("keeps a half-written mail through the lock, and does not offer it again while it is sent", async () => {
    await start();
    await visit(/^Inbox/);
    await press("New mail");
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "a@b.example" } });
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Half a" } });
    await emit("lock-state", { locked: true, method: "hello", after: 5 });
    expect(screen.queryByDisplayValue("Half a")).toBeNull();
    await emit("lock-state", { locked: false, method: "hello", after: 5 });
    expect(screen.getByDisplayValue("Half a")).toBeTruthy();
    let done = () => {};
    core.answers.mail_send = () => new Promise<void>((resolve) => (done = resolve));
    await press("Send");
    await emit("lock-state", { locked: true, method: "hello", after: 5 });
    await emit("lock-state", { locked: false, method: "hello", after: 5 });
    expect(screen.queryByDisplayValue("Half a")).toBeNull();
    done();
    await settle();
    await visit(/^Home/);
    await visit(/^Inbox/);
    expect(screen.queryByDisplayValue("Half a")).toBeNull();
    expect(all("mail_send")).toHaveLength(1);
  });

  it("shows the working account when the other one is signed out", async () => {
    core.answers.mail_list = (args: Record<string, unknown>) => (args.id === "outlook" ? refuse("signed-out")() : inbox(args));
    await start();
    await visit(/^Inbox/);
    expect(subjects()).toEqual(["Old"]);
    await press("Connect Outlook");
    expect(screen.getByRole("heading", { name: "Connect Outlook" })).toBeTruthy();
  });

  it("keeps the website until an account is connected, and can go back to it", async () => {
    core.answers.mail_accounts = [];
    await start();
    expect(openIds()).toEqual(["gmail", "outlook"]);
    await visit(/^Gmail/);
    fireEvent.change(screen.getByLabelText("Client ID"), { target: { value: "id" } });
    fireEvent.change(screen.getByLabelText("Client secret"), { target: { value: "secret" } });
    core.answers.mail_connect = () => void (core.answers.mail_accounts = [{ id: "gmail", address: "me@g.example" }]);
    await press("Sign in");
    expect(last("mail_connect")).toEqual({ id: "gmail", registration: { clientId: "id", clientSecret: "secret", tenant: "" } });
    expect(openIds()).toEqual(["outlook"]);
    await visit(/^Outlook/);
    await press("Use the website instead");
    expect(last("show_tab") ?? openIds()).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Connect Outlook" })).toBeNull();
  });
});
