import { useCallback, useEffect, useState } from "react";
import { onNotified, setNotificationRules, sharingApp, type Notified } from "./bridge";
import type { NotificationRules, QuietHours } from "./prefs";

const KEEP = 20;
const CHECK_SHARING_EVERY = 15_000;

export type Quiet =
  | { readonly why: "off" }
  | { readonly why: "sharing"; readonly app: string }
  | { readonly why: "hours"; readonly to: number }
  | { readonly why: "paused"; readonly until: number };

/** Whether the time of day lies in the quiet hours, which may pass midnight. Rust decides the same way. */
export function isQuietHour({ on, from, to }: QuietHours, minute: number): boolean {
  return on && (from <= to ? minute >= from && minute < to : minute >= from || minute < to);
}

/** Why Windows notifications are held back right now, or null when they are not. */
export function quietReason(rules: NotificationRules, sharing: string | null, now: number): Quiet | null {
  if (!rules.on) return { why: "off" };
  if (rules.pausedUntil !== null && now < rules.pausedUntil) return { why: "paused", until: rules.pausedUntil };
  const time = new Date(now);
  if (isQuietHour(rules.quietHours, time.getHours() * 60 + time.getMinutes())) return { why: "hours", to: rules.quietHours.to };
  if (rules.pauseWhileSharing && sharing) return { why: "sharing", app: sharing };
  return null;
}

/** Sends the rules to Rust and keeps the short list under the bell, in memory only. */
export function useNotifications(rules: NotificationRules) {
  const [items, setItems] = useState<readonly Notified[]>([]);
  const [sharing, setSharing] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    setNotificationRules(rules).catch((error: unknown) => console.error("could not save notification rules", error));
  }, [rules]);

  useEffect(() => {
    const stop = onNotified((item) => setItems((all) => [item, ...all].slice(0, KEEP)));
    stop.catch((error: unknown) => console.error("could not follow notifications", error));
    return () => void stop.then((unlisten) => unlisten()).catch(() => undefined);
  }, []);

  /** Only the bell uses this. Rust checks for itself whenever a notification arrives. */
  const checkSharing = useCallback(() => {
    setNow(Date.now());
    sharingApp().then(setSharing, () => setSharing(null));
  }, []);

  const matters = rules.on && rules.pauseWhileSharing;
  useEffect(() => {
    checkSharing();
    if (!matters) return;
    const timer = setInterval(() => !document.hidden && checkSharing(), CHECK_SHARING_EVERY);
    return () => clearInterval(timer);
  }, [checkSharing, matters]);

  return { items, quiet: quietReason(rules, sharing, now), checkSharing };
}
