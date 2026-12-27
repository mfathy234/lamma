import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TabState } from "./services";

const core = vi.hoisted(() => ({
  calls: [] as { command: string; args: unknown }[],
  listeners: new Map<string, (event: { payload: unknown }) => void>(),
  tabs: [] as unknown[],
  sharing: null as string | null,
  fail: "" as string,
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (command: string, args: unknown) => {
    core.calls.push({ command, args });
    if (command === core.fail) throw new Error("refused");
    if (command === "tab_states") return core.tabs;
    if (command === "sharing_app") return core.sharing;
    return undefined;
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

const tab = (id: TabState["id"], page: TabState["page"], unread = 0): TabState => ({ id, page, unread, sound: false });
const emit = (name: string, payload: unknown) => act(async () => core.listeners.get(name)?.({ payload }));
const last = (command: string) => core.calls.findLast((call) => call.command === command)?.args;
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));
const start = async () => {
  const view = render(<App />);
  await settle();
  return view;
};
const press = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};
const openIds = () => (last("set_open_tabs") as { tabs: { id: string }[] }).tabs.map(({ id }) => id);
const store = (prefs: object) => localStorage.setItem("centralchat.prefs", JSON.stringify({ look: 2, welcomed: true, ...prefs }));
const choose = async (label: string, option: string | RegExp) => {
  fireEvent.click(screen.getByLabelText(label));
  fireEvent.click(within(screen.getByRole("listbox", { hidden: true })).getByText(option));
  await settle();
};
const sidebar = () => within(screen.getByRole("navigation"));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  localStorage.clear();
  store({});
  core.calls.length = 0;
  core.sharing = null;
  core.fail = "";
  core.tabs = [tab("whatsapp", "open", 28), tab("messenger", "open", 2), tab("instagram", "open"), tab("discord", "opening")];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("home", () => {
  it("adds up the unread numbers and lists who is waiting, most first", async () => {
    const { container } = await start();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("30 unread");
    const waiting = [...container.querySelectorAll(".waiting b")].map((node) => node.textContent);
    expect(waiting).toEqual(["WhatsApp", "Messenger"]);
  });

  it("never calls a web tab connected, and promises nothing that is missing", async () => {
    const { container } = await start();
    expect(container.textContent).not.toMatch(/\bConnected\b/);
    expect(container.textContent).not.toMatch(/Coming next/);
  });

  it("keeps mail out of the number that matters", async () => {
    core.tabs = [tab("whatsapp", "open", 28), tab("gmail", "open", 3000)];
    const { container } = await start();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("28 unread");
    expect(container.querySelector(".waiting")?.textContent).not.toContain("Gmail");
    expect(screen.getByRole("heading", { name: "Mail" })).toBeTruthy();
  });

  it("follows changes from Rust", async () => {
    await start();
    await emit("tab-state", tab("discord", "open", 5));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("35 unread");
  });

  it("says so when the web tabs cannot be followed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    core.fail = "tab_states";
    await start();
    expect(screen.getByRole("alert").textContent).toContain("could not start its web tabs");
  });
});

describe("web tabs", () => {
  it("shows the real page only once loaded, and hides it on leaving", async () => {
    await start();
    fireEvent.click(sidebar().getByRole("button", { name: /^Discord/ }));
    await settle();
    expect(screen.getByText("Opening Discord…")).toBeTruthy();
    expect(last("show_tab")).toBeUndefined();
    await emit("tab-state", tab("discord", "open"));
    await settle();
    expect(last("show_tab")).toMatchObject({ id: "discord" });
    fireEvent.click(sidebar().getByRole("button", { name: "Home" }));
    await settle();
    expect(core.calls.at(-1)?.command).toBe("hide_tabs");
  });

  it("stops covering a slow page after eight seconds", async () => {
    await start();
    fireEvent.click(sidebar().getByRole("button", { name: /^Discord/ }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(8000)));
    expect(screen.getByText("Still loading")).toBeTruthy();
    expect(last("show_tab")).toMatchObject({ id: "discord" });
    await press("Open in browser");
    expect(last("open_tab_in_browser")).toEqual({ id: "discord" });
  });

  it("does not get stuck when a slow page is reloaded and stays slow", async () => {
    await start();
    fireEvent.click(sidebar().getByRole("button", { name: /^Discord/ }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(8000)));
    await press("Reload");
    expect(screen.getByText("Opening Discord…")).toBeTruthy();
    await act(async () => void (await vi.advanceTimersByTimeAsync(8000)));
    expect(screen.getByText("Still loading")).toBeTruthy();
  });

  it("moves the keyboard into the page once, not on every resize", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    await start();
    fireEvent.click(sidebar().getByRole("button", { name: /^WhatsApp/ }));
    await settle();
    expect(last("show_tab")).toMatchObject({ focus: true });
    fireEvent(window, new Event("resize"));
    await settle();
    expect(last("show_tab")).toMatchObject({ focus: false });
  });

  it("clears a page left over from before the interface restarted", async () => {
    await start();
    expect(core.calls.some((call) => call.command === "hide_tabs")).toBe(true);
  });

  it("offers a reload when a page fails", async () => {
    core.tabs = [tab("messenger", "failed")];
    await start();
    fireEvent.click(sidebar().getByRole("button", { name: /^Messenger/ }));
    await settle();
    expect(screen.getByText("Couldn’t load Messenger")).toBeTruthy();
    await press("Reload");
    expect(last("reload_tab")).toEqual({ id: "messenger", restart: false });
  });

  it("makes room for the bell menu and comes back after it", async () => {
    await start();
    fireEvent.click(sidebar().getByRole("button", { name: /^WhatsApp/ }));
    await settle();
    const placed = () => core.calls.filter((call) => /show_tab|hide_tabs/.test(call.command)).at(-1)?.command;
    expect(placed()).toBe("show_tab");
    fireEvent.click(document.querySelector(".bell") as Element);
    await settle();
    expect(placed()).toBe("hide_tabs");
    fireEvent.keyDown(document, { key: "Escape" });
    await settle();
    expect(placed()).toBe("show_tab");
  });

  it("opens the app whose Windows notification was clicked", async () => {
    await start();
    await emit("open-tab", "whatsapp");
    expect(sidebar().getByRole("button", { name: /^WhatsApp/ }).getAttribute("aria-current")).toBe("page");
  });
});

describe("notifications", () => {
  it("lists the app and the time, and pauses for an hour", async () => {
    await start();
    await emit("notified", { id: "messenger", at: Date.now() });
    fireEvent.click(document.querySelector(".bell") as Element);
    expect(within(screen.getByRole("dialog")).getByText("Messenger")).toBeTruthy();
    await press("Pause 1 hour");
    expect(last("set_notification_rules")).toMatchObject({ rules: { pausedUntil: Date.now() + 3_600_000 } });
    await press("Turn back on");
    expect(last("set_notification_rules")).toMatchObject({ rules: { pausedUntil: null } });
  });

  it("pauses until turned back on, which is no real date", async () => {
    await start();
    fireEvent.click(document.querySelector(".bell") as Element);
    await press("Until I turn it back on");
    expect(screen.getByText("Paused until you turn them back on")).toBeTruthy();
    expect(last("set_notification_rules")).toMatchObject({ rules: { pausedUntil: Number.MAX_SAFE_INTEGER } });
  });

  it("names the app that is capturing the screen", async () => {
    core.sharing = "Discord";
    await start();
    fireEvent.click(document.querySelector(".bell") as Element);
    await settle();
    expect(screen.getByText("Paused: Discord is capturing your screen")).toBeTruthy();
  });
});

describe("settings", () => {
  it("turns off one app's Windows notifications only", async () => {
    await start();
    await press("Settings");
    fireEvent.click(document.querySelectorAll(".tabs button")[1] as Element);
    fireEvent.click(screen.getByRole("checkbox", { name: "Discord · Windows notifications" }));
    await settle();
    expect(last("set_notification_rules")).toMatchObject({
      rules: { apps: { discord: { on: true, windows: false }, whatsapp: { on: true, windows: true } } },
    });
  });

  it("opens and closes the tab of an app that is switched", async () => {
    await start();
    expect(openIds()).toEqual(["whatsapp", "messenger", "instagram", "discord", "teams", "meet", "telegram", "gmail", "outlook"]);
    await press("Settings");
    await press("Apps");
    fireEvent.click(screen.getByRole("checkbox", { name: "Show Yahoo" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Show Discord" }));
    await settle();
    expect(openIds()).toEqual(["whatsapp", "messenger", "instagram", "teams", "meet", "telegram", "gmail", "outlook", "yahoo"]);
    expect(sidebar().queryByRole("button", { name: /^Discord/ })).toBeNull();
    expect(sidebar().getByRole("button", { name: /^Yahoo/ })).toBeTruthy();
  });

  it("changes the app icons and the font, also on the websites", async () => {
    const { container } = await start();
    const first = () => container.querySelector("nav .logo") as Element;
    expect(first().className).toContain("app-whatsapp");
    await press("Settings");
    await press("Lamma icons");
    expect(first().className).toBe("logo ours");
    await press("Round");
    expect(first().className).toBe("logo round app-whatsapp");
    await press("Initials");
    expect(first().textContent).toBe("Wa");
    fireEvent.click(screen.getByLabelText("English font"));
    fireEvent.click(screen.getByRole("option", { name: "Literata", hidden: true }));
    fireEvent.click(screen.getByLabelText("Arabic font"));
    fireEvent.click(screen.getByRole("option", { name: "Cairo", hidden: true }));
    await act(async () => undefined);
    expect(document.documentElement.style.getPropertyValue("--font")).toMatch(/^"Lamma literata", "Lamma ar cairo", .*serif$/);
    expect(last("set_site_styles")).toMatchObject({ fonts: { latin: "literata", arabic: "cairo" } });
    await press("Reset fonts");
    expect(last("set_site_styles")).toMatchObject({ fonts: { latin: "geist", arabic: "readex-pro" } });
  });

  it("gives one website a theme of its own", async () => {
    const style = { getPropertyValue: () => "#102030" } as unknown as CSSStyleDeclaration;
    vi.spyOn(window, "getComputedStyle").mockReturnValue(style);
    await start();
    expect(Object.keys((last("set_site_styles") as { styles: object }).styles)).toContain("discord");
    await press("Settings");
    fireEvent.click(document.querySelectorAll(".tabs button")[2] as Element);
    await choose("Look of Discord", "Its own look");
    await settle();
    expect(Object.keys((last("set_site_styles") as { styles: object }).styles)).not.toContain("discord");
    vi.mocked(window.getComputedStyle).mockRestore();
  });

  describe("accounts", () => {
    beforeEach(() => {
      HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      HTMLDialogElement.prototype.close = function () { this.open = false; };
    });
    const addSecondGmail = async () => {
      await start();
      await press("Settings");
      await press("Apps");
      await press("Add another Gmail account");
      fireEvent.change(screen.getByRole("textbox", { name: "Gmail · Name of account 2" }), { target: { value: "Work" } });
      await settle();
    };

    it("adds a second one under its own name", async () => {
      await addSecondGmail();
      expect(openIds().filter((id) => id.startsWith("gmail"))).toEqual(["gmail", "gmail_2"]);
      expect((last("set_open_tabs") as { tabs: unknown[] }).tabs).toContainEqual({ id: "gmail_2", name: "Gmail · Work" });
      expect(sidebar().getByRole("button", { name: /^Gmail · Work/ })).toBeTruthy();
    });

    it("asks by name before signing one out, and can be cancelled", async () => {
      await addSecondGmail();
      await press("Remove Gmail · Work");
      const dialog = within(screen.getByRole("dialog"));
      expect(dialog.getByRole("heading").textContent).toBe("Remove Gmail · Work?");
      fireEvent.click(dialog.getByRole("button", { name: "Keep it" }));
      await settle();
      expect(last("forget_account")).toBeUndefined();
      await press("Remove Gmail · Work");
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove Gmail · Work" }));
      await settle();
      expect(last("forget_account")).toEqual({ id: "gmail_2" });
      expect(openIds()).not.toContain("gmail_2");
    });

    it("keeps the account when signing out fails", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      await addSecondGmail();
      core.fail = "forget_account";
      await press("Remove Gmail · Work");
      fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove Gmail · Work" }));
      await settle();
      expect(screen.getByText(/could not be signed out/)).toBeTruthy();
      expect(openIds()).toContain("gmail_2");
      vi.mocked(console.error).mockRestore();
    });
  });

  it("lets Mar3y out on the screen, and takes him back when his own menu hides him", async () => {
    localStorage.setItem("centralchat.mar3y.place", "300,-20");
    await start();
    expect(last("show_mar3y")).toEqual({ on: true, at: [300, -20] });
    expect(document.querySelector(".cc-companion")).toBeNull();
    await emit("mar3y-hide", null);
    expect(last("show_mar3y")).toMatchObject({ on: false });
  });

  it("shows Mar3y once on every page when he lives in the window", async () => {
    store({ mar3yPlace: "window" });
    await start();
    expect(sidebar().queryByRole("button", { name: /^Mar3y,/ })).toBeNull();
    fireEvent.click(sidebar().getByRole("button", { name: /^WhatsApp/ }));
    await settle();
    expect(sidebar().getByRole("button", { name: /^Mar3y,/ })).toBeTruthy();
    expect(document.querySelectorAll(".cc-companion")).toHaveLength(1);
  });

  it("removes Mar3y, and remembers it", async () => {
    store({ mar3yPlace: "window" });
    const first = await start();
    expect(screen.getByRole("button", { name: /^Mar3y,/ })).toBeTruthy();
    await press("Settings");
    fireEvent.click(screen.getByRole("checkbox", { name: /Show Mar3y/ }));
    first.unmount();
    await start();
    expect(screen.queryByRole("button", { name: /^Mar3y,/ })).toBeNull();
  });

  it("changes theme, mode and language at once", async () => {
    await start();
    await press("Settings");
    await press("Night Orbit");
    await press("Dark");
    await press("العربية");
    expect({ ...document.body.dataset }).toMatchObject({ theme: "night-orbit", mode: "dark" });
    expect(document.documentElement.dir).toBe("rtl");
    expect(last("set_tabs_dark")).toEqual({ dark: true });
    expect(screen.getByRole("heading", { name: "الإعدادات" })).toBeTruthy();
  });

  it("hides and shows the sidebar with Ctrl+B", async () => {
    await start();
    fireEvent.keyDown(document, { key: "b", ctrlKey: true });
    expect(screen.queryByRole("navigation")).toBeNull();
    fireEvent.keyDown(document, { key: "b", ctrlKey: true });
    expect(screen.getByRole("navigation")).toBeTruthy();
  });
});

describe("the welcome steps", () => {
  it("open no website until they are done, then open the chosen ones", async () => {
    store({ welcomed: false });
    await start();
    expect(openIds()).toEqual([]);
    expect(last("show_mar3y")).toMatchObject({ on: false });
    expect(screen.queryByRole("navigation")).toBeNull();
    await press("Continue");
    await press("Yahoo");
    await press("Discord");
    await press("Continue");
    await press("Continue");
    fireEvent.click(screen.getByRole("checkbox", { name: /Same layout for chats/ }));
    await press("Continue");
    await press("WhatsApp");
    expect(openIds()).toEqual(["whatsapp", "messenger", "instagram", "teams", "meet", "telegram", "gmail", "outlook", "yahoo"]);
    expect(JSON.parse(localStorage.getItem("centralchat.prefs") ?? "")).toMatchObject({
      welcomed: true, layouts: { messenger: "ours", discord: "ours", whatsapp: "ours", teams: "original" },
    });
    expect(sidebar().getByRole("button", { name: /^WhatsApp/ }).getAttribute("aria-current")).toBeTruthy();
  });

  it("can be skipped, and shown again from Settings", async () => {
    store({ welcomed: false });
    await start();
    await press("Skip");
    await press("Settings");
    await press("General");
    await press("Show again");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Welcome to Lamma");
  });
});
