import type { Gesture, Mood, Pose, TreatId } from "./types";

const TAU = Math.PI * 2;

export const REST: Pose = { look: [0, 0], lids: 0, nod: [0, 0], tail: 0, yawn: 0, treat: null };

/** Milliseconds, as in Dawsha. */
export const LENGTH: Readonly<Record<Gesture, number>> = {
  blink: 600,
  slowBlink: 1900,
  lookAround: 2400,
  flick: 1400,
  yawn: 2100,
  belly: 3000,
  remote: 2800,
  cup: 4200,
  box: 5000,
  ful: 5600,
};

/** The one frame of each treat shown when motion is reduced. */
export const STILL_AT: Readonly<Record<TreatId, number>> = {
  belly: 0.4,
  remote: 0.55,
  cup: 0.6,
  box: 0.48,
  ful: 0.53,
};

export function isTreat(gesture: Gesture): gesture is TreatId {
  return Object.hasOwn(STILL_AT, gesture);
}

export function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function smooth(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Rises to 1, stays there between `rise` and `fall`, and goes back to 0. */
export function hold(t: number, rise: number, fall: number): number {
  if (t < rise) return smooth(t / rise);
  if (t > fall) return smooth((1 - t) / (1 - fall));
  return 1;
}

/** 0 before `from`, 1 after `to`, eased between. */
export function part(t: number, from: number, to: number): number {
  return smooth((t - from) / (to - from));
}

export function mix(a: number, b: number, share: number): number {
  return a + (b - a) * share;
}

/** The pose `t` (0 to 1) of the way through `gesture`. */
export function pose(gesture: Gesture, t: number): Pose {
  const at = clamp(t, 0, 1);
  if (isTreat(gesture)) return { ...REST, treat: { id: gesture, t: at } };
  switch (gesture) {
    case "blink":
      return { ...REST, lids: Math.abs(Math.sin(at * TAU)) };
    case "slowBlink":
      return { ...REST, lids: hold(at, 0.35, 0.65) };
    case "lookAround": {
      const side = at < 0.5 ? -hold(at * 2, 0.25, 0.75) : hold((at - 0.5) * 2, 0.25, 0.75);
      return { ...REST, look: [side * 4.5, -0.5], nod: [side * 2, 0] };
    }
    case "flick":
      return {
        ...REST,
        tail: Math.abs(Math.sin(at * 2 * TAU)) * 0.24 * (1 - at * 0.5),
        look: [3.5 * hold(at, 0.2, 0.8), 1],
      };
    case "yawn": {
      const open = hold(at, 0.4, 0.7);
      return { ...REST, yawn: open, lids: open, nod: [0, -2.5 * open] };
    }
  }
}

/** The small things done unasked in a mood; a sleeper does none. */
export function idleGestures(mood: Mood): readonly Gesture[] {
  switch (mood) {
    case "idle":
      return ["blink", "blink", "slowBlink", "flick", "blink", "lookAround", "blink", "yawn"];
    case "working":
      return ["blink", "blink", "slowBlink"];
    case "waiting":
      return ["blink"];
    case "sleeping":
      return [];
  }
}
