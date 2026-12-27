import { describe, expect, it } from "vitest";
import { hold, idleGestures, isTreat, LENGTH, part, pose, REST, STILL_AT } from "./pose";
import { lookToward } from "./pointer";
import { mar3y } from "./drawing";
import { TREATS } from "./words";
import type { Gesture, Mood, TreatId } from "./types";

const MOODS: readonly Mood[] = ["idle", "working", "waiting", "sleeping"];

describe("timing", () => {
  it("keeps Dawsha's lengths", () => {
    expect([LENGTH.belly, LENGTH.remote, LENGTH.cup, LENGTH.box, LENGTH.ful]).toEqual([3000, 2800, 4200, 5000, 5600]);
  });

  it("holds between rise and fall and eases a part", () => {
    expect([hold(0, 0.2, 0.8), hold(0.5, 0.2, 0.8), hold(1, 0.2, 0.8)]).toEqual([0, 1, 0]);
    expect([part(0, 0.2, 0.4), part(0.3, 0.2, 0.4), part(1, 0.2, 0.4)]).toEqual([0, expect.closeTo(0.5), 1]);
  });

  it("starts and ends every small gesture at rest", () => {
    for (const gesture of ["blink", "slowBlink", "lookAround", "flick", "yawn"] as Gesture[]) {
      for (const t of [0, 1]) {
        const at = pose(gesture, t);
        for (const value of [at.lids, at.tail, at.yawn, ...at.nod]) expect(Math.abs(value)).toBeLessThan(1e-9);
      }
    }
  });

  it("passes a treat on with its place in time, clamped", () => {
    expect(pose("cup", 2)).toEqual({ ...REST, treat: { id: "cup", t: 1 } });
    expect(isTreat("blink")).toBe(false);
    expect(Object.keys(STILL_AT)).toEqual(TREATS.map((treat) => treat.id));
  });

  it("leaves a sleeper alone", () => {
    expect(idleGestures("sleeping")).toEqual([]);
    expect(idleGestures("idle")).toContain("flick");
  });

  it("turns the eyes toward the pointer, never past their reach", () => {
    expect(lookToward(0, 0)).toEqual([0, 0]);
    expect(lookToward(1000, 0)).toEqual([3, 0]);
    expect(lookToward(0, -100)).toEqual([0, -1.5]);
  });
});

describe("scene", () => {
  it("draws him in every mood and every treat without bad numbers", () => {
    for (const mood of MOODS) expect(mar3y(mood, REST, 1)).not.toMatch(/NaN|undefined|Infinity/);
    for (const id of Object.keys(STILL_AT) as TreatId[])
      for (let t = 0; t <= 1; t += 0.01) expect(mar3y("idle", pose(id, t), 1)).not.toMatch(/NaN|undefined/);
  });

  it("keeps Mar3y white with a green eye and a blue one", () => {
    const art = mar3y("idle", REST, 1);
    for (const colour of ["#faf7f1", "#a8b24e", "#62aee4", "--companion-cushion", "--companion-outline"])
      expect(art).toContain(colour);
  });

  it("drops the whiskers when small", () => {
    expect(mar3y("idle", REST, 24 / 128)).not.toContain("M34 82Q22 80");
  });
});
