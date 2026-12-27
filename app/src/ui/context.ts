import { createContext, use } from "react";
import type { Prefs } from "../prefs";

export interface Ui {
  readonly prefs: Prefs;
  readonly change: (next: Partial<Prefs>) => void;
  readonly dark: boolean;
  /** Picks the text in the chosen language. */
  readonly t: (en: string, ar: string) => string;
}

export const UiContext = createContext<Ui | null>(null);

export function useUi(): Ui {
  const ui = use(UiContext);
  if (!ui) throw new Error("useUi needs UiContext");
  return ui;
}

const locale = (language: Prefs["language"]) => (language === "ar" ? "ar-EG" : "en-US");

export const clock = (at: number, language: Prefs["language"]) =>
  new Intl.DateTimeFormat(locale(language), { hour: "numeric", minute: "2-digit" }).format(at);

const DAY = 86_400_000;
/** The time for today, the date for anything older. */
export const moment = (at: number, language: Prefs["language"]) => {
  const midnight = new Date().setHours(0, 0, 0, 0);
  if (at >= midnight) return clock(at, language);
  const thisYear = at > Date.now() - 300 * DAY;
  return new Intl.DateTimeFormat(locale(language), { month: "short", day: "numeric", ...(thisYear ? {} : { year: "numeric" }) }).format(at);
};

export const today = (at: number, language: Prefs["language"]) =>
  new Intl.DateTimeFormat(locale(language), { weekday: "long", month: "long", day: "numeric" }).format(at);
