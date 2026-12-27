import { describe, expect, it, vi } from "vitest";
import { MAIL_TABS, WEB_TABS } from "../services";
import { hex, mix, parseColour, type Rgb } from "./colour";
import { DEFAULT_PREFS } from "../prefs";
import { canStyle, siteCss, siteStyles } from "./css";
import { canArrange, layoutCss } from "./layout";
import { themeFor, type Palette } from "./palette";

const grey = (value: number): Rgb => [value, value, value];
const palette: Palette = {
  dark: true, ground: grey(10), sheet: grey(20), raised: grey(30), ink: grey(240), muted: grey(170),
  accent: [52, 211, 153], fill: [27, 110, 80], own: [24, 64, 48],
};

describe("colours", () => {
  it.each([
    ["#34d399", "#34d399"],
    ["oklch(1 0 0)", "#ffffff"],
    ["oklch(0 0 0)", "#000000"],
    ["oklch(0.628 0.2577 29.23)", "#ff0000"],
  ])("reads %s", (text, want) => {
    const colour = parseColour(text);
    expect(colour && hex(colour)).toBe(want);
  });
  it.each(["", "red", "rgb(1 2 3)", "#fff"])("refuses %j", (text) => expect(parseColour(text)).toBeNull());
  it("mixes", () => expect(mix(grey(100), grey(0), 0.25)).toEqual(grey(25)));
});

describe("website styles", () => {
  it("only sets named settings: no layout, no address to load", () => {
    for (const id of WEB_TABS.filter(canStyle)) {
      const css = siteCss(id, palette);
      expect(css).not.toMatch(/url\(|@import|undefined|NaN/);
      const plain = [...css.matchAll(/[{;]\s*([a-z][\w-]*)\s*:/g)].map((match) => match[1]);
      expect(new Set(plain)).toEqual(new Set(["color-scheme", "accent-color", "background", "scrollbar-color"]));
      expect(css.split("{").length, id).toBe(css.split("}").length);
    }
  });
  it("changes the layout only through named settings, and only where asked", () => {
    expect(WEB_TABS.filter(canArrange)).toEqual(["whatsapp", "messenger", "instagram", "discord", "telegram"]);
    for (const id of WEB_TABS.filter(canArrange)) {
      const [settings = ""] = layoutCss(id).split("\n}");
      expect(settings.split("\n").slice(1).every((line) => /^ {2}--[\w-]+: [^;]+ !important;$/.test(line)), id).toBe(true);
    }
    const looks = { ...DEFAULT_PREFS.looks, discord: "original", telegram: "original" } as const;
    const layouts = { ...DEFAULT_PREFS.layouts, discord: "ours", whatsapp: "ours" } as const;
    vi.stubGlobal("document", { createElement: () => ({ dataset: {}, remove() {} }), body: { append() {} } });
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
    expect(siteStyles({ theme: "lantern", looks, layouts }, true)).toEqual({ discord: layoutCss("discord"), whatsapp: layoutCss("whatsapp") });
    expect(layoutCss("whatsapp")).toMatch(/:has\(> #side\):not\(:has\(#main\)\)/);
    expect(layoutCss("whatsapp")).toMatch(/drawer-left[^{]*\{ flex: 0 0 340px/);
    expect(layoutCss("whatsapp")).not.toMatch(/url\(|@import/);
    vi.unstubAllGlobals();
  });
  it("speaks each site's own format", () => {
    expect(siteCss("telegram", palette)).toContain('--font-family: "CentralChat"');
    expect(siteCss("discord", palette)).toContain("--background-base-lower: #141414 !important");
    expect(siteCss("instagram", palette)).toContain("--ig-primary-background: 20, 20, 20 !important");
    expect(siteCss("whatsapp", palette)).toContain("--WDS-surface-default-RGB: 20, 20, 20 !important");
  });
  it("leaves alone what it cannot style", () => {
    expect(MAIL_TABS.filter(canStyle)).toEqual(["outlook", "outlook-work"]);
    expect(siteCss("gmail", palette)).toBe("");
  });
  it("follows the app, a theme of its own, or nothing", () => {
    expect(themeFor("match", "lantern")).toBe("lantern");
    expect(themeFor("paper-fold", "lantern")).toBe("paper-fold");
    expect(themeFor("original", "lantern")).toBeNull();
  });
});
