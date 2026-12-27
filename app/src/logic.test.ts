import { describe, expect, it } from "vitest";
import { answerTo, type Person } from "./mail";
import { isQuietHour } from "./useNotifications";
import { frameFor } from "./ui/MailReader";
import { findPlaces } from "./ui/Switcher";
import { DEFAULT_PREFS, openTabs, parsePrefs } from "./prefs";
import { WEB_TABS, accountOf, isMail, newTab, replaceTab, serviceOf, tabId, totalUnread } from "./services";

describe("prefs", () => {
  it("keeps valid choices and repairs the rest", () => {
    const prefs = parsePrefs(JSON.stringify({ look: 2, theme: "night-orbit", mode: "neon", apps: { yahoo: true, discord: 1 }, looks: { discord: "original", gmail: "x" }, sidebar: false, mar3y: 7 }));
    expect(prefs).toEqual({
      ...DEFAULT_PREFS, theme: "night-orbit", sidebar: false, sharedEngine: false,
      apps: { ...DEFAULT_PREFS.apps, yahoo: true }, looks: { ...DEFAULT_PREFS.looks, discord: "original" },
    });
  });

  it("brings the new look once to someone with older settings, and keeps the rest", () => {
    const old = parsePrefs(JSON.stringify({ theme: "paper-fold", mode: "light", language: "ar" }));
    expect(old).toMatchObject({ theme: "lantern", mode: "dark", language: "ar" });
  });

  it.each([null, "", "{", "null", "[]", '"x"'])("survives %j", (raw) => {
    // Someone who has settings keeps the sign-ins of the separate engines.
    expect(parsePrefs(raw)).toEqual({ ...DEFAULT_PREFS, sharedEngine: raw === null });
  });
});

describe("accounts", () => {
  it("opens every account of the apps that are on, in dock order", () => {
    const prefs = parsePrefs(JSON.stringify({ look: 2, accounts: { gmail: [{ n: 3, name: "Work" }], yahoo: [{ n: 2 }] } }));
    expect(prefs.accounts.gmail).toEqual([{ n: 1, name: "" }, { n: 3, name: "Work" }]);
    expect(openTabs(prefs).filter((id) => serviceOf(id) === "gmail")).toEqual(["gmail", "gmail_3"]);
    expect(openTabs(prefs)).not.toContain("yahoo_2");
  });

  it("drops accounts that cannot exist", () => {
    const { accounts } = parsePrefs(JSON.stringify({ look: 2, accounts: { gmail: [{ n: 10 }, { n: 0 }, 7, null], outlook: "x" } }));
    expect([accounts.gmail, accounts.outlook]).toEqual([[{ n: 1, name: "" }], [{ n: 1, name: "" }]]);
  });

  it("reads an id back, also for a service with a dash", () => {
    expect([tabId("outlook-work", 1), tabId("outlook-work", 2)]).toEqual(["outlook-work", "outlook-work_2"]);
    expect([serviceOf("outlook-work_2"), accountOf("outlook-work_2"), accountOf("gmail")]).toEqual(["outlook-work", 2, 1]);
    expect(isMail("gmail_4")).toBe(true);
  });
});

describe("tabs", () => {
  const FIRST = WEB_TABS.map(newTab);
  it("adds up unread without changing the previous list", () => {
    const next = replaceTab(FIRST, { id: "whatsapp", page: "open", unread: 28, sound: false });
    expect(totalUnread(next)).toBe(28);
    expect(totalUnread(FIRST)).toBe(0);
    expect(totalUnread(replaceTab(next, { id: "gmail", page: "open", unread: 3000, sound: false }))).toBe(28);
  });
});

describe("small rules", () => {
  it("keeps quiet hours, also past midnight", () => {
    const night = { on: true, from: 22 * 60, to: 7 * 60 };
    expect([22 * 60, 0, 419, 420, 720].map((minute) => isQuietHour(night, minute))).toEqual([true, true, true, false, false]);
    expect(isQuietHour({ ...night, on: false }, 0)).toBe(false);
  });

  it("finds places by the start of any word first", () => {
    const names = ["Teams", "Gmail · Work", "WhatsApp", "Outlook work"].map((name) => ({ name }));
    expect(findPlaces(names, "w").map(({ name }) => name)).toEqual(["WhatsApp", "Gmail · Work", "Outlook work"]);
    expect(findPlaces(names, "am").map(({ name }) => name)).toEqual(["Teams"]);
    expect(findPlaces(names, " ")).toHaveLength(4);
  });

  it("lets a mail load pictures only when asked, and nothing else ever", () => {
    expect(frameFor("<p>x</p>", false)).toContain("default-src 'none'; img-src data:;");
    expect(frameFor("<p>x</p>", true)).toContain("img-src data: https: http:;");
    expect(frameFor("", true)).not.toContain("script-src");
  });

  it("answers the right people", () => {
    const [me, mona, desk] = ["me@a.example", "mona@a.example", "desk@a.example"].map((address) => ({ name: "", address })) as [Person, Person, Person];
    const mail = (from: Person, to: readonly Person[]) => ({ id: "1", from, to, subject: "", snippet: "", at: 0, unread: false });
    expect(answerTo({ summary: mail(mona, [me]), replyTo: [] }, "me@a.example")).toBe("mona@a.example");
    expect(answerTo({ summary: mail(mona, [me]), replyTo: [desk] }, "me@a.example")).toBe("desk@a.example");
    expect(answerTo({ summary: mail(me, [mona, desk]), replyTo: [] }, "Me@A.example")).toBe("mona@a.example, desk@a.example");
  });

  it("repairs the new choices", () => {
    const prefs = parsePrefs(JSON.stringify({ sleepAfter: 7, sleeps: { discord: true, gmail: 1 }, notifications: { quietHours: { on: true, from: 1440, to: 60 }, apps: { gmail: { until: -1 } } } }));
    expect([prefs.sleepAfter, prefs.sleeps.discord, prefs.sleeps.gmail]).toEqual([30, true, false]);
    expect(prefs.notifications.quietHours).toEqual({ on: true, from: 1320, to: 60 });
    expect(prefs.notifications.apps.gmail.until).toBeNull();
  });
});
