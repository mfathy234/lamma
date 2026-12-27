/**
 * What each website is painted with. The sites define their look in named settings (CSS variables);
 * we give those our values, and touch neither layout nor content. When a site renames a setting,
 * that part falls back to its own colour, and the new name belongs here.
 */
import type { Prefs } from "../prefs";
import { WEB_TABS, type WebTab } from "../services";
import { alpha, hex, mix, triplet, type Rgb } from "./colour";
import { layoutCss } from "./layout";
import { readPalette, themeFor, type Palette } from "./palette";

export type SiteStyles = Partial<Readonly<Record<WebTab, string>>>;
type Values = Readonly<Record<string, string>>;

/** "CentralChat" is the font pair that style.rs adds to the page. */
const FONT = '"CentralChat", "Segoe UI Variable Text", "Segoe UI", sans-serif';

/** One value for many settings: `"a b"` becomes `--a` and `--b`. */
const same = (names: string, value: string): Values =>
  Object.fromEntries(names.trim().split(/\s+/).map((name) => [name, value]));

function rule(selector: string, values: Values): string {
  const lines = Object.entries(values).map(([name, value]) => `  --${name}: ${value} !important;`);
  return `${selector} {\n${lines.join("\n")}\n}`;
}

const shared = (p: Palette) => `:root { color-scheme: ${p.dark ? "dark" : "light"}; accent-color: ${hex(p.accent)}; }
::selection { background: ${alpha(p.accent, 0.32)}; }
* { scrollbar-color: ${alpha(p.ink, 0.22)} transparent; }`;

const step = (p: Palette, share: number): string => hex(mix(p.ink, p.raised, share));

function discord(p: Palette): string {
  const ink = (opacity: number) => alpha(p.ink, opacity);
  return rule(":root, .theme-dark, .theme-darker, .theme-midnight, .theme-light, .visual-refresh", {
    ...same("background-base-lowest", hex(p.ground)),
    ...same("background-base-lower background-base-low chat-background-default", hex(p.sheet)),
    ...same("background-surface-high modal-background", hex(p.raised)),
    ...same("background-surface-higher", step(p, 0.04)),
    ...same("background-surface-highest", step(p, 0.08)),
    ...same("background-mod-muted interactive-background-hover control-icon-only-background-hover", ink(0.05)),
    ...same("background-mod-subtle control-secondary-background-default input-background-default", ink(0.07)),
    ...same("background-mod-normal interactive-background-active control-secondary-background-hover", ink(0.1)),
    ...same("background-mod-strong interactive-background-selected control-secondary-background-active", ink(0.13)),
    ...same("border-muted app-frame-border border-subtle", ink(0.07)),
    ...same("border-normal input-border-default", ink(0.12)),
    ...same("border-strong", ink(0.28)),
    ...same("text-default text-strong interactive-text-active interactive-text-hover icon-default icon-strong", hex(p.ink)),
    ...same("control-secondary-text-default control-secondary-text-hover control-secondary-text-active", hex(p.ink)),
    ...same("text-muted text-subtle interactive-text-default icon-subtle icon-muted channels-default channel-icon", hex(p.muted)),
    ...same("interactive-icon-default input-placeholder-text-default", hex(p.muted)),
    ...same("text-link text-brand border-focus", hex(p.accent)),
    ...same("brand-500 background-brand control-primary-background-default", hex(p.fill)),
    ...same("brand-560 brand-600 control-primary-background-hover control-primary-background-active", hex(mix(p.fill, [0, 0, 0], 0.86))),
    ...same("scrollbar-thin-thumb scrollbar-auto-thumb", ink(0.2)),
    ...same("scrollbar-thin-track scrollbar-auto-track", "transparent"),
    ...same("font-primary font-display font-headline", FONT),
  });
}

/** Settings that Facebook's Messenger and Instagram's chat have in common. */
function meta(p: Palette): Values {
  const ink = (opacity: number) => alpha(p.ink, opacity);
  return {
    ...same("surface-background web-wash card-background card-background-flat messenger-card-background", hex(p.sheet)),
    ...same("nav-bar-background mwp-header-background-color", hex(p.sheet)),
    ...same("wash", hex(p.ground)),
    ...same("popover-background card-background-filled secondary-button-background-floating", hex(p.raised)),
    ...same("primary-text primary-icon secondary-button-text", hex(p.ink)),
    ...same("secondary-text secondary-icon placeholder-text placeholder-icon", hex(p.muted)),
    ...same("divider card-border-color media-inner-border", ink(0.09)),
    ...same("hover-overlay", ink(0.06)),
    ...same("press-overlay", ink(0.1)),
    ...same("comment-background input-background secondary-button-background", ink(0.08)),
    ...same("accent blue-link", hex(p.accent)),
    ...same("primary-button-background", hex(p.fill)),
    ...same("primary-button-text", "#ffffff"),
    ...same("highlight-bg primary-deemphasized-button-background", alpha(p.accent, 0.15)),
    ...same("primary-deemphasized-button-text", hex(p.accent)),
    ...same("chat-incoming-message-bubble-background-color", hex(p.raised)),
    ...same("chat-outgoing-message-bubble-background-color bubbleContentUserBackgroundColor", hex(p.fill)),
    ...same("scroll-thumb", ink(0.22)),
    ...same("font-family-segoe font-family-apple font-family-default font-family-system font-family-system-prism", FONT),
  };
}

const messenger = (p: Palette) => rule(":root, .__fb-dark-mode, .__fb-light-mode", meta(p));

function instagram(p: Palette): string {
  const line = mix(p.ink, p.sheet, 0.12);
  const numbers = (names: string, colour: Rgb) => same(names, triplet(colour));
  return rule(
    ":root, .__ig-dark-mode, .__ig-light-mode, .__fb-dark-mode, .__fb-light-mode",
    {
      ...meta(p),
      ...numbers("ig-primary-background", p.sheet),
      ...numbers("ig-secondary-background ig-highlight-background ig-banner-background", mix(p.ink, p.sheet, 0.06)),
      ...numbers("ig-elevated-background ig-bubble-background ig-dropdown-background", p.raised),
      ...numbers("ig-secondary-elevated-background ig-elevated-highlight-background ig-secondary-button-background", mix(p.ink, p.raised, 0.08)),
      ...numbers("ig-separator ig-elevated-separator ig-stroke post-separator ig-text-input-border-prism", line),
      ...numbers("ig-primary-text ig-primary-icon ig-secondary-button", p.ink),
      ...numbers("ig-secondary-text ig-secondary-icon ig-tertiary-text", p.muted),
      ...numbers("ig-primary-button ig-colors-button-primary-background ig-badge", p.fill),
      ...numbers("ig-colors-button-primary-background--hover ig-colors-button-primary-background--pressed", mix(p.fill, p.ground, 0.86)),
      ...numbers("ig-link ig-colors-button-borderless-text ig-colors-button-primary-link-text", p.accent),
    },
  );
}

function whatsapp(p: Palette): string {
  const ink = (opacity: number) => alpha(p.ink, opacity);
  /** Most settings come twice: as a colour and as its three numbers. */
  const both = (names: string, colour: Rgb): Values => ({
    ...same(names, hex(colour)),
    ...same(names.trim().split(/\s+/).map((name) => `${name}-RGB`).join(" "), triplet(colour)),
  });
  return rule(":root, body, body.dark, #app", {
    ...both("WDS-surface-default WDS-background-wash-plain WDS-background-wash-inset", p.sheet),
    ...both("WDS-surface-emphasized WDS-surface-elevated-default WDS-background-elevated-wash-plain WDS-background-elevated-wash-inset", p.raised),
    ...both("WDS-surface-elevated-emphasized", mix(p.ink, p.raised, 0.06)),
    ...same("WDS-surface-highlight WDS-components-active-list-row", ink(0.07)),
    ...same("WDS-surface-pressed", ink(0.12)),
    ...both("WDS-content-default WDS-content-action-default", p.ink),
    ...same("WDS-content-deemphasized WDS-systems-bubble-content-deemphasized", hex(p.muted)),
    ...same("WDS-lines-divider WDS-lines-outline-deemphasized", ink(0.09)),
    ...same("WDS-lines-outline-default", ink(0.3)),
    ...both("WDS-accent WDS-content-action-emphasized WDS-persistent-always-branded WDS-secondary-positive", p.accent),
    ...same("WDS-content-external-link WDS-persistent-activity-indicator", hex(p.accent)),
    ...same("WDS-accent-deemphasized WDS-secondary-positive-deemphasized WDS-components-filter-surface-selected", hex(p.own)),
    ...same("WDS-accent-emphasized", hex(mix(p.accent, p.ink, 0.5))),
    ...same("WDS-content-on-accent", hex(p.dark ? p.ground : [255, 255, 255])),
    ...both("WDS-systems-chat-background-wallpaper", p.ground),
    ...same("WDS-systems-chat-foreground-wallpaper", hex(mix(p.accent, p.ground, 0.1))),
    ...same("WDS-systems-chat-surface-tray", hex(p.sheet)),
    ...same("WDS-systems-chat-surface-composer WDS-systems-bubble-surface-system", hex(p.raised)),
    ...both("WDS-systems-bubble-surface-incoming", p.raised),
    ...both("WDS-systems-bubble-surface-outgoing", p.own),
    ...same("font-family-segoe font-family-apple font-family-default", FONT),
  });
}

/** Outlook and Teams. Outlook uses two generations of Microsoft's Fluent settings side by side. */
function outlook(p: Palette): string {
  const ink = (opacity: number) => alpha(p.ink, opacity);
  return rule(":root, body, #app, .ms-Fabric, .fui-FluentProvider", {
    ...same("white colorNeutralBackground1 colorNeutralCardBackground", hex(p.sheet)),
    ...same("neutralLighterAlt neutralLighter colorNeutralBackground2 colorNeutralBackground3", hex(p.raised)),
    ...same("colorNeutralBackground4 colorNeutralBackground5 colorNeutralBackground6", hex(p.ground)),
    ...same("neutralLight colorNeutralBackground1Hover colorSubtleBackgroundHover", hex(mix(p.ink, p.sheet, 0.07))),
    ...same("neutralQuaternaryAlt neutralQuaternary colorNeutralBackground1Selected colorSubtleBackgroundSelected", hex(mix(p.ink, p.sheet, 0.11))),
    ...same("colorNeutralBackground1Pressed colorSubtleBackgroundPressed neutralTertiaryAlt", hex(mix(p.ink, p.sheet, 0.14))),
    ...same("black neutralDark neutralPrimary neutralPrimaryAlt colorNeutralForeground1", hex(p.ink)),
    ...same("neutralSecondary neutralTertiary colorNeutralForeground2 colorNeutralForeground3 colorNeutralForeground4", hex(p.muted)),
    ...same("themePrimary themeSecondary themeDark themeDarkAlt themeDarker", hex(p.accent)),
    ...same("themeLight themeLighter themeLighterAlt colorBrandBackground2", hex(p.own)),
    ...same("colorBrandBackground colorCompoundBrandBackground", hex(p.fill)),
    ...same("colorBrandForeground1 colorBrandForegroundLink colorCompoundBrandForeground1 colorCompoundBrandStroke", hex(p.accent)),
    ...same("colorNeutralStroke1 colorNeutralStroke2 colorNeutralStroke3", ink(0.12)),
    ...same("fontFamilyBase", FONT),
  });
}

function telegram(p: Palette): string {
  return rule(":root, html, body", {
    ...same("color-background color-background-compact-menu color-reply-active", hex(p.sheet)),
    ...same("color-background-secondary color-background-secondary-accent color-item-active", hex(p.raised)),
    ...same("theme-background-color", hex(p.ground)),
    ...same("color-background-own", hex(p.own)),
    ...same("color-text color-text-lighter", hex(p.ink)),
    ...same("color-text-secondary color-text-meta color-placeholders color-icon-secondary", hex(p.muted)),
    ...same("color-borders color-borders-input color-dividers", alpha(p.ink, 0.12)),
    ...same("color-chat-hover color-item-hover", alpha(p.ink, 0.06)),
    ...same("color-primary color-chat-active color-own-links", hex(p.fill)),
    ...same("color-links color-accent-own", hex(p.accent)),
    ...same("font-family", FONT),
  });
}

const SITES: Partial<Readonly<Record<WebTab, (palette: Palette) => string>>> = {
  whatsapp, messenger, instagram, discord, telegram, outlook, "outlook-work": outlook, teams: outlook,
};

/** Sites whose look we can change. The others offer no named settings to give our values to. */
export const canStyle = (id: WebTab): boolean => id in SITES;

export const siteCss = (id: WebTab, palette: Palette): string => {
  const paint = SITES[id];
  return paint ? `${shared(palette)}\n${paint(palette)}` : "";
};

export function siteStyles(prefs: Pick<Prefs, "theme" | "looks" | "layouts">, dark: boolean): SiteStyles {
  const styles: { -readonly [Id in WebTab]?: string } = {};
  for (const id of WEB_TABS) {
    const theme = canStyle(id) ? themeFor(prefs.looks[id], prefs.theme) : null;
    const palette = theme && readPalette(theme, dark);
    const css = [palette && siteCss(id, palette), prefs.layouts[id] === "ours" && layoutCss(id)].filter(Boolean).join("\n");
    if (css) styles[id] = css;
  }
  return styles;
}
