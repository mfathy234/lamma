/** The app lock. Rust keeps it; while locked, Rust also refuses to show a website or any mail. */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

export type LockMethod = "hello" | "pin";
export interface LockState {
  readonly locked: boolean;
  readonly method: LockMethod | null;
  /** Minutes without mouse or keyboard; 0 is never. */
  readonly after: number;
}
export const LOCK_AFTER = [0, 1, 5, 15, 30, 60] as const;
export const SHORTEST_PIN = 4;
const OPEN: LockState = { locked: false, method: null, after: 0 };

/** Without a PIN, Windows Hello is asked. */
export const unlock = (pin: string | null) => invoke<void>("unlock", { pin });
export const lockNow = () => invoke<void>("lock_now");
export const setLock = (method: LockMethod | null, pin: string | null, proof: string | null) =>
  invoke<void>("set_lock", { method, pin, proof });
export const setLockAfter = (minutes: number, proof: string | null) => invoke<void>("set_lock_after", { minutes, proof });
/** Guarding less asks for proof first. Rust decides the same way. */
export const guardsLess = (before: number, after: number) => before !== 0 && (after === 0 || after > before);

export function lockProblem(error: unknown, t: (en: string, ar: string) => string): string {
  switch (error) {
    case "wrong":
      return t("That was not right. Try again.", "غير صحيح. حاول مجددًا.");
    case "wait":
      return t("Too many tries. Wait 30 seconds.", "محاولات كثيرة. انتظر 30 ثانية.");
    case "unavailable":
      return t("Windows Hello is not set up on this computer.", "لم يتم إعداد Windows Hello على هذا الجهاز.");
    case "too-short":
      return t(`Use at least ${SHORTEST_PIN} characters.`, `استخدم ${SHORTEST_PIN} أحرف على الأقل.`);
    default:
      return t("That did not work. Try again.", "لم ينجح ذلك. حاول مجددًا.");
  }
}

/** `null` until Rust has answered, so nothing flashes before the lock screen. */
export function useLock(): LockState | null {
  const [state, setState] = useState<LockState | null>(null);
  useEffect(() => {
    let disposed = false;
    const stop = listen<LockState>("lock-state", ({ payload }) => !disposed && setState(payload));
    stop
      .then(() => invoke<LockState | undefined>("lock_state"))
      .then((now) => !disposed && setState((newer) => newer ?? now ?? OPEN))
      .catch((error: unknown) => {
        console.error("could not read the lock", error);
        // Closed when in doubt. Rust still decides who gets in.
        if (!disposed) setState((newer) => newer ?? { ...OPEN, locked: true, method: "hello" });
      });
    return () => {
      disposed = true;
      void stop.then((unlisten) => unlisten()).catch(() => undefined);
    };
  }, []);
  return state;
}
