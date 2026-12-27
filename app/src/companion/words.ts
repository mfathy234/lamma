import type { Language, Localized, Mood, Treat } from "./types";

export const NAME: Localized = { en: "Mar3y", ar: "مرعي" };

export const TREATS: readonly Treat[] = [
  { id: "belly", label: { en: "Rub his belly", ar: "دغدغ له بطنه" } },
  { id: "remote", label: { en: "Hand him the remote", ar: "ناوله الريموت" } },
  { id: "cup", label: { en: "Give him a cup", ar: "ضع أمامه كوبًا" } },
  { id: "box", label: { en: "Give him a box", ar: "أعطه صندوقًا" } },
  { id: "ful", label: { en: "Give him a ful sandwich", ar: "هات له ساندويتش فول" } },
];

/** What he is doing, said after his name. */
const STATES: Readonly<Record<Mood, Localized>> = {
  idle: { en: "on his sofa, unimpressed", ar: "متكئ على كنبته، غير منبهر" },
  working: { en: "answering on his laptop", ar: "يرد من اللابتوب" },
  waiting: { en: "says someone is waiting for your reply", ar: "يموء: هناك من ينتظر ردك" },
  sleeping: { en: "asleep. Messages can wait", ar: "نائم. الرسائل تنتظر" },
};

const PET: Localized = { en: "Rub his belly", ar: "دغدغ بطنه" };

export function characterName(mood: Mood, language: Language): string {
  return `${NAME[language]}, ${STATES[mood][language]}. ${PET[language]}`;
}

export function menuName(language: Language): string {
  return language === "ar" ? `أحضر شيئًا لـ${NAME.ar}` : `Bring ${NAME.en} something`;
}
