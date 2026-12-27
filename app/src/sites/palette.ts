import type { Prefs, SiteLook } from "../prefs";
import { mix, parseColour, type Rgb } from "./colour";

/** The colours a website is painted with, darkest ground first in a dark theme. */
export interface Palette {
  readonly dark: boolean;
  readonly ground: Rgb;
  readonly sheet: Rgb;
  readonly raised: Rgb;
  readonly ink: Rgb;
  readonly muted: Rgb;
  readonly accent: Rgb;
  /** Behind white text: buttons and counts. */
  readonly fill: Rgb;
  /** Behind the person's own messages. */
  readonly own: Rgb;
}

const BLACK: Rgb = [0, 0, 0];

/** Reads a theme from tokens.css, so websites and our own pages cannot drift apart. */
export function readPalette(theme: Prefs["theme"], dark: boolean): Palette | null {
  const probe = document.createElement("i");
  probe.dataset.theme = theme;
  probe.dataset.mode = dark ? "dark" : "light";
  probe.hidden = true;
  document.body.append(probe);
  const style = getComputedStyle(probe);
  const colours = ["--chrome", "--sheet", "--raised", "--ink", "--muted", "--accent"].map((name) =>
    parseColour(style.getPropertyValue(name)),
  );
  probe.remove();
  const [ground, sheet, raised, ink, muted, accent] = colours;
  if (!ground || !sheet || !raised || !ink || !muted || !accent) return null;
  return {
    dark, ground, sheet, raised, ink, muted, accent,
    fill: dark ? mix(accent, BLACK, 0.52) : accent,
    own: mix(accent, sheet, dark ? 0.24 : 0.2),
  };
}

export const themeFor = (look: SiteLook, own: Prefs["theme"]): Prefs["theme"] | null =>
  look === "original" ? null : look === "match" ? own : look;
