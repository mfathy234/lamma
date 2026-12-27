// Mar3y in his four moods.
import { drawTreat } from "./mar3y-treats";
import { cushion, head, limb, paw, shape, sideTail, slouch, sole, upright, type Snout } from "./mar3y-parts";
import { ellipse, group, path, placed, themed, turned } from "./svg";
import type { Mood, Pose } from "./types";

const CURLED = "M20 112C18 94 40 86 70 87C100 88 114 98 112 111Q110 121 64 121.5Q22 121 20 112Z";
/** How far the lids hang while he rests: unimpressed. */
const UNIMPRESSED = 0.36;

export function mar3y(mood: Mood, pose: Pose, px: number): string {
  if (pose.treat) return drawTreat(pose.treat.id, pose.treat.t, px);
  return mood === "sleeping" ? curled(pose, px) : awake(mood, pose, px);
}

function awake(mood: Mood, pose: Pose, px: number): string {
  const snout = (rest: Snout): Snout => (pose.yawn > 0.2 ? "yawn" : rest);
  if (mood === "waiting") return calling(pose, snout("meow"), px);
  const working = mood === "working";
  const arms = working
    ? laptop()
    : limb("M47 84Q42 97 55 104", 9.5) + paw(59, 105, 0.24) + paw(98, 97, 0.42);
  return (
    cushion() +
    sideTail(pose.tail, working) +
    slouch() +
    arms +
    head(
      {
        x: (working ? 64 : 66) + pose.nod[0],
        y: (working ? 48 : 47) + pose.nod[1],
        turn: working ? 0 : 0.1,
        size: 0.76,
      },
      {
        eyes: "open",
        lids: working ? pose.lids : Math.max(pose.lids, UNIMPRESSED),
        look: working ? [pose.look[0], 3] : pose.look,
        track: working ? "x" : "both",
        mouth: snout(working ? "plain" : "smug"),
        open: pose.yawn,
      },
      px,
    )
  );
}

/** Upright and meowing, with a raised paw. */
function calling(pose: Pose, mouth: Snout, px: number): string {
  const hand = group(placed(101, 76, 0.28, 0.82, sole(0, 0, 0)), "cc-wave");
  return (
    turned(80, 114, pose.tail, group(limb("M80 114Q112 119 117 101Q118 90 109 87", 11.5), "cc-sway cc-sway-up")) +
    upright() +
    limb("M81 98Q94 92 98 80", 9) +
    hand +
    head(
      { x: 62 + pose.nod[0], y: 54 + pose.nod[1], turn: -0.05, size: 0.84 },
      { eyes: "wide", lids: pose.lids, look: [0, -1], mouth, open: pose.yawn },
      px,
    ) +
    hand
  );
}

/** The laptop on his lap; the paws type in turn. */
function laptop(): string {
  return (
    path("M38 94H90L94 117H34Z", themed("laptop", "#8d98a8")) +
    path("M41 97H87L90 114H38Z", themed("laptop-screen", "#5e6877")) +
    ellipse(64, 105.5, 3.4, 3.4, "#c9d2dd") +
    path("M31 116.5H97Q98 121 94 121H34Q30 121 31 116.5Z", themed("laptop-base", "#aeb8c6")) +
    group(paw(43, 95, -0.14), "cc-type") +
    group(paw(85, 95, 0.14), "cc-type cc-type-other")
  );
}

function curled(pose: Pose, px: number): string {
  return (
    shape(CURLED) +
    head(
      { x: 52, y: 82, turn: -0.087, size: 0.72 },
      { eyes: "closed", lids: 1, look: [0, 0], mouth: pose.yawn > 0.2 ? "yawn" : "plain", open: pose.yawn },
      px,
    ) +
    limb("M107 108Q99 119 78 117.5Q62 116 52 118", 11.5) +
    paw(35, 117, 0)
  );
}
