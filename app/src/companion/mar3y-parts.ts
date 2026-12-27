// Mar3y's body, head and face, drawn from the same shapes as in Dawsha.
import { clamp } from "./pose";
import { ellipse, group, lid, line, moved, path, placed, themed, turned, yawn } from "./svg";

export const WEAR = {
  body: "#faf7f1",
  shade: "#e6ded1",
  outline: themed("outline", "#bfb3a2"),
  ink: "#3a3034",
  cheek: "#f3b4b4",
} as const;

const GREEN = "#a8b24e";
const BLUE = "#62aee4";
const NOSE_PINK = "#ee9797";

const HEAD =
  "M64 26C83 26 97 34 102 50C105 58 114 64 114 78C114 97 90 106 64 106C38 106 14 97 14 78C14 64 23 58 26 50C31 34 45 26 64 26Z";
const EARS = [
  "M25 55C18 42 15 27 16.5 16Q18 10 24 12.5C36 17 47 23 55 31Z",
  "M103 55C110 42 113 27 111.5 16Q110 10 104 12.5C92 17 81 23 73 31Z",
];
const LININGS = [
  "M28.5 46C23.5 37 21 28 21.5 20Q23 17 26 18.5C33 21.5 40 26 45 31Q35 36 28.5 46Z",
  "M99.5 46C104.5 37 107 28 106.5 20Q105 17 102 18.5C95 21.5 88 26 83 31Q93 36 99.5 46Z",
];
const BROW = "M57 34q1.5 4 1 8M71 34q-1.5 4 -1 8M64 32v8";
const WHISKERS = "M34 82Q22 80 10 81M35 88Q24 89 13 93M94 82Q106 80 118 81M93 88Q104 89 115 93";
const NOSE = "M58.5 75Q64 72.5 69.5 75Q69 79 64 81Q59 79 58.5 75Z";
const SMUG = "M64 81v3M54 84.5q4 5 10 0.2q6.5 5 11 -1.7";
const PLAIN = "M64 81v3M58 86.5q6 -2.5 12 0";
const CUSHION = "M92 58Q108 52 122 56Q126 57 125 62Q121 88 125 114Q126 120 119 120H90Q84 90 92 58Z";
const TORSO = "M48 74C37 88 34 106 44 118Q64 124 86 118C95 104 92 88 80 74Z";
/** Left open where it meets the body, so no line crosses it. */
const LEG_LONG = "M54 98C42 97 28 102 18 105C9 108 9 121 19 122.5C34 124 52 123 64 119";
const LEG_BENT = "M76 119C70 106 76 91 90 90C103 90 110 102 108 113C107 120 99 122 90 122Z";
const UPRIGHT = "M48 82C40 94 37 108 43 117Q64 124.5 85 117C91 108 88 94 80 82Z";

export type Snout = "smug" | "plain" | "meow" | "yawn" | "hidden";

/** Which way the pupils may follow the pointer. */
export type Track = "both" | "x" | "none";

export interface Face {
  readonly eyes: "open" | "wide" | "closed";
  readonly lids: number;
  readonly look: readonly [number, number];
  readonly mouth: Snout;
  /** How far the mouth is open in a yawn. */
  readonly open?: number;
  /** How round the cheeks are, 0 to 1. */
  readonly full?: number;
  readonly whiskers?: boolean;
  readonly track?: Track;
}

export interface At {
  readonly x: number;
  readonly y: number;
  readonly turn: number;
  readonly size: number;
}

/** A white shape with the soft edge that keeps him visible on a light theme. */
export const shape = (d: string): string => path(d, WEAR.body) + line(d, WEAR.outline, 1.8);

/** An arm, a leg or the tail along a line. */
export const limb = (d: string, width: number): string =>
  line(d, WEAR.outline, width + 3.4) + line(d, WEAR.body, width);

export const round = (x: number, y: number, rx: number, ry: number): string =>
  ellipse(x, y, rx + 0.9, ry + 0.9, WEAR.outline) + ellipse(x, y, rx - 0.9, ry - 0.9, WEAR.body);

/** A foot seen from below, with its pads. */
export function sole(x: number, y: number, turn: number): string {
  const toes = [[-4.4, -2], [-1.6, -4.8], [1.6, -4.8], [4.4, -2]] as const;
  const pads = toes.map(([tx, ty]) => ellipse(tx, ty, 1.5, 1.8, WEAR.cheek)).join("");
  return placed(x, y, turn, 1, round(0, 0, 8, 9.6) + ellipse(0, 3, 3.8, 3.2, WEAR.cheek) + pads);
}

export const paw = (x: number, y: number, turn: number): string =>
  placed(x, y, turn, 1, round(0, 0, 7.4, 5.8) + line("M-2.2 1.5v2.6M2.2 1.5v2.6", WEAR.outline, 1.3));

export const cushion = (): string =>
  path(CUSHION, themed("cushion", "#d9cbb8")) +
  line("M118 62Q114.5 88 118 113", themed("cushion-seam", "#c6b59e"), 1.6);

/** The tail beside the long leg, turned about its root. */
export const sideTail = (turn: number, sway = false): string => {
  const tail = limb("M46 112Q24 112 13 101Q5 92 10 84", 11);
  return turned(46, 112, turn, sway ? group(tail, "cc-sway cc-sway-side") : tail);
};

/** Leaning back with one leg out and one knee up. */
export function slouch(): string {
  const chest = shape(TORSO) + path("M53 88Q65 96 78 88Q80 98 65 101Q51 98 53 88Z", WEAR.shade, 0.5);
  const toes = line("M7 -1.5q2.5 1.5 2 4M2.5 -0.5q2.5 1.5 2 4", WEAR.outline, 1.3);
  return (
    limb("M84 82Q98 88 99 100", 9.5) +
    placed(64, 118, 0.087, 1, moved(-64, -118, chest)) +
    shape(LEG_LONG) +
    sole(17, 113, -0.21) +
    shape(LEG_BENT) +
    placed(103, 118, 0.05, 1, round(0, 0, 13, 5.8) + toes)
  );
}

/** Sitting up with both front paws down; a paw that is busy is left out. */
export function upright(left = true, right = true): string {
  return (
    shape(UPRIGHT) +
    path("M53 96Q64 106 75 96Q77 108 64 113Q51 108 53 96Z", WEAR.shade, 0.5) +
    (left ? paw(53, 118, 0) : "") +
    (right ? paw(75, 118, 0) : "")
  );
}

function eyes(face: Face): string {
  if (face.eyes === "closed" || face.lids >= 0.82) return line("M35 64q9 7 18 0M75 64q9 7 18 0", WEAR.ink, 3);
  const wide = face.eyes === "wide";
  const ry = wide ? 12.5 : 11.3;
  const [prx, pry] = wide ? [6.6, 8.6] : [5.2, 7.6];
  const track = face.track ?? "none";
  // How far a pupil can turn before it leaves the iris.
  const dx = clamp(face.look[0], -3.8, 3.8);
  const dy = clamp(face.look[1], -3, 3);
  return ([[44, GREEN], [84, BLUE]] as const)
    .map(([cx, iris]) => {
      const x = cx + dx;
      const y = 63 + dy;
      const pupil =
        ellipse(x, y, prx, pry, WEAR.ink) +
        ellipse(x - 3, y - 4, 2.9, 2.9, "#ffffff") +
        ellipse(x + 2.6, y + 3.8, 1.3, 1.3, "#ffffff");
      return (
        ellipse(cx, 63, 11.8, ry + 1.3, WEAR.ink) +
        ellipse(cx, 63, 10.5, ry, iris) +
        ellipse(cx, 68.5, 6.5, 4.5, "#ffffff", 0.28) +
        (track === "none" ? pupil : group(pupil, `cc-look-${track}`)) +
        (face.lids > 0.05 ? lid(cx, 63, ry, face.lids, WEAR.body, WEAR.ink, 2.4) : "")
      );
    })
    .join("");
}

function mouth(face: Face): string {
  switch (face.mouth) {
    case "smug":
      return line(SMUG, WEAR.ink, 2.2);
    case "plain":
      return line(PLAIN, WEAR.ink, 2.2);
    case "meow":
      return line("M64 81v2.5", WEAR.ink, 2.2) + ellipse(64, 90, 5.5, 6.5, WEAR.ink) + ellipse(64, 93.2, 3.6, 2.8, NOSE_PINK);
    case "yawn":
      return yawn(face.open ?? 0, WEAR.ink, WEAR.cheek);
    case "hidden":
      return "";
  }
}

/** The head, placed; whiskers are left out when the head is too small on screen (`px` = screen pixels per unit). */
export function head(at: At, face: Face, px: number): string {
  const full = face.full ?? 0;
  const cheeks = [26, 102];
  const whiskers = (face.whiskers ?? true) && px * at.size * 128 >= 28;
  const art =
    EARS.map(shape).join("") +
    (full > 0 ? cheeks.map((x) => round(x, 82, 14 + 4 * full, 15)).join("") : "") +
    shape(HEAD) +
    (full > 0 ? cheeks.map((x) => ellipse(x, 82, 12 + 4 * full, 13, WEAR.body)).join("") : "") +
    LININGS.map((d) => path(d, WEAR.cheek)).join("") +
    line(BROW, WEAR.shade, 2.2) +
    eyes(face) +
    [29, 99].map((x) => ellipse(x, 81, 7, 4.2, WEAR.cheek, 0.6)).join("") +
    (whiskers ? line(WHISKERS, WEAR.outline, 1.2) : "") +
    path(NOSE, NOSE_PINK) +
    mouth(face);
  return placed(at.x, at.y, at.turn, at.size, moved(-64, -64, art));
}
