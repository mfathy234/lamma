/** What the main window and Mar3y's own window tell each other. Both read the same storage. */
import type { Mood } from "./companion";

const MOOD = "centralchat.mar3y.mood";
const PLACE = "centralchat.mar3y.place";
const MOODS: readonly Mood[] = ["idle", "working", "waiting", "sleeping"];

export const sayMood = (mood: Mood): void => localStorage.setItem(MOOD, mood);
export const readMood = (): Mood => MOODS.find((mood) => mood === localStorage.getItem(MOOD)) ?? "idle";

/** Where he was last put, in screen pixels. */
export function readPlace(): readonly [number, number] | null {
  const [x, y, ...rest] = (localStorage.getItem(PLACE) ?? "").split(",").map(Number);
  return Number.isInteger(x) && Number.isInteger(y) && !rest.length ? [x as number, y as number] : null;
}
export const savePlace = (x: number, y: number): void => localStorage.setItem(PLACE, `${Math.round(x)},${Math.round(y)}`);
