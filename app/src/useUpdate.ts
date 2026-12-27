import { useCallback, useEffect, useRef, useState } from "react";
import { checkUpdate, installUpdate, type Release } from "./bridge";

export type UpdateState = "idle" | "checking" | "current" | "failed" | "installing" | "refused";

export interface Updates {
  readonly state: UpdateState;
  /** A newer version, once one was found. */
  readonly release: Release | null;
  /** The person chose to be left alone about this one until Lamma starts again. */
  readonly later: boolean;
  readonly check: () => void;
  readonly install: () => void;
  readonly postpone: () => void;
}

/** Not while everything else is still opening. */
const FIRST_CHECK = 15_000;
const CHECK_EVERY = 24 * 60 * 60_000;

/** Looks for a newer Lamma when it starts and once a day, and installs it only when told to. */
export function useUpdate(automatic: boolean): Updates {
  const [state, setState] = useState<UpdateState>("idle");
  const [release, setRelease] = useState<Release | null>(null);
  const [skipped, setSkipped] = useState("");
  const busy = useRef(false);

  const look = useCallback(async (asked: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (asked) setState("checking");
    try {
      const found = (await checkUpdate()) ?? null;
      setRelease(found);
      setState(asked && !found ? "current" : "idle");
    } catch (error) {
      console.error("could not look for a new version", error);
      // Nobody asked, so nobody needs to hear about it.
      if (asked) setState("failed");
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (!automatic) return;
    const first = setTimeout(() => void look(false), FIRST_CHECK);
    const daily = setInterval(() => void look(false), CHECK_EVERY);
    return () => {
      clearTimeout(first);
      clearInterval(daily);
    };
  }, [automatic, look]);

  const install = async () => {
    if (busy.current || !release) return;
    busy.current = true;
    setState("installing");
    try {
      await installUpdate(release.version);
    } catch (error) {
      console.error("could not install the new version", error);
      setState("refused");
      // It may have been replaced by a still newer one, which would be refused every time.
      await checkUpdate().then((found) => setRelease(found ?? null), () => undefined);
    } finally {
      busy.current = false;
    }
  };

  return {
    state,
    release,
    later: release !== null && skipped === release.version,
    check: () => void look(true),
    install: () => void install(),
    postpone: () => release && setSkipped(release.version),
  };
}
