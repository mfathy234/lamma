import { accountOf, serviceOf, type Launcher, type ServiceId, type TabId } from "../services";

/** Two letters where one would fit several apps. */
const SERVICE: Readonly<Record<ServiceId, string>> = {
  whatsapp: "Wa", messenger: "Me", instagram: "Ig", discord: "Di", teams: "Te", meet: "Mt", telegram: "Tg", gmail: "Gm", outlook: "Ou",
  "outlook-work": "Ow", yahoo: "Ya", icloud: "iC", proton: "Pr", signal: "Si", slack: "Sl",
};

/** The first visible character, whole even when it is an emoji, without the Arabic "the". */
function firstLetter(name: string): string {
  const word = name.trim().replace(/^ال(?=.)/, "");
  return [...new Intl.Segmenter().segment(word)][0]?.segment.toUpperCase() ?? "";
}

/**
 * The app's letter and the account's: "Work" is GW at Gmail and OW at Outlook, so they stay apart.
 * `name` is what the person calls the account, or empty.
 */
export function initialsFor(id: TabId | Launcher, name: string): string {
  if (id === "signal" || id === "slack") return SERVICE[id];
  const [service, n] = [serviceOf(id), accountOf(id)];
  const second = firstLetter(name) || (n === 1 ? "" : n);
  return second ? `${SERVICE[service][0]}${second}` : SERVICE[service];
}
