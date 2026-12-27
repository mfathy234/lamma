// Plays gestures outside React: a frame loop only while one runs, a timer between the small ones.
import { idleGestures, isTreat, LENGTH, pose, REST, STILL_AT } from "./pose";
import type { Gesture, Mood, Pose } from "./types";

/** The wait between two small things, in milliseconds: at least, and up to this much more. */
export const IDLE_GAP = [3500, 4500] as const;

export interface PlayerState {
  readonly mood: Mood;
  /** Reduced motion. */
  readonly still: boolean;
  /** On screen in a visible window. */
  readonly active: boolean;
}

export function createPlayer(paint: (pose: Pose) => void, random: () => number = Math.random) {
  let state: PlayerState = { mood: "idle", still: false, active: false };
  let running: Gesture | null = null;
  let current: Pose = REST;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const show = (next: Pose) => {
    current = next;
    paint(next);
  };

  const halt = () => {
    if (frame) cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    timer = undefined;
    running = null;
  };

  const wait = () => {
    const choices = idleGestures(state.mood);
    if (!state.active || state.still || !choices.length) return;
    timer = setTimeout(() => {
      const next = choices[Math.floor(random() * choices.length)];
      if (next) play(next);
    }, IDLE_GAP[0] + random() * IDLE_GAP[1]);
  };

  const finish = () => {
    halt();
    show(REST);
    wait();
  };

  const play = (gesture: Gesture) => {
    if (!state.active) return;
    halt();
    running = gesture;
    if (state.still) {
      show(pose(gesture, isTreat(gesture) ? STILL_AT[gesture] : 0.5));
      timer = setTimeout(finish, LENGTH[gesture]);
      return;
    }
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = (now - start) / LENGTH[gesture];
      if (t >= 1) return finish();
      show(pose(gesture, t));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  return {
    play,
    update(next: PlayerState) {
      const same = next.still === state.still && next.active === state.active;
      const moodOnly = same && next.mood !== state.mood;
      state = next;
      // Something asked for is not cut short by a change of mood.
      if (moodOnly && running && isTreat(running)) return paint(current);
      if (!same || moodOnly) {
        halt();
        current = REST;
        wait();
      }
      paint(current);
    },
    stop() {
      halt();
      // So that the next update starts again, as when React remounts.
      state = { ...state, active: false };
    },
  };
}
