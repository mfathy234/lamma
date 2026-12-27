// What Mar3y does with what he is given. Each is drawn from how far it is, 0 to 1.
import { mix, part } from "./pose";
import { cushion, head, limb, paw, shape, sideTail, slouch, sole, upright, WEAR, type Face } from "./mar3y-parts";
import { ellipse, line, moved, path, placed, themed } from "./svg";
import type { TreatId } from "./types";

const TAU = Math.PI * 2;
const CARD = themed("box", "#c99a63");
const FLAP = themed("box-flap", "#ddb27c");
const INSIDE = themed("box-inside", "#8e6840");
const TAPE = "#e9cfa6";
const WOOD = themed("wood", "#a98a66");
const CUP = themed("cup", "#f0705f");
const CUP_DARK = "#d9574c";
const COFFEE = "#7a4a34";
const PLASTIC = themed("remote", "#39404e");
const SIGNAL = "#7cc4ff";
const CRUST = "#d9a35c";
const CRUST_DARK = "#b67b3b";
const FUL = "#7b4a2d";
const FUL_LIGHT = "#9c653f";
const HERB = "#6fa84f";
const TOMATO = "#e5584a";

export function drawTreat(treat: TreatId, t: number, px: number): string {
  switch (treat) {
    case "belly":
      return belly(t, px);
    case "cup":
      return cup(t, px);
    case "box":
      return boxed(t, px);
    case "ful":
      return ful(t, px);
    case "remote":
      return remote(t, px);
  }
}

/** On his back, rocking, with all four paws in the air. */
function belly(t: number, px: number): string {
  const rock = Math.sin(t * 4 * TAU) * part(t, 0, 0.15) * (1 - part(t, 0.85, 1));
  const a = rock * 3;
  const b = -rock * 3;
  const happy: Face = { eyes: "closed", lids: 1, look: [0, 0], mouth: "smug" };
  const art =
    limb("M100 106Q120 108 120 94Q119 86 112 88", 11) +
    shape("M34 104C36 88 60 82 82 86C102 90 110 104 104 113Q96 121 64 121Q36 121 34 104Z") +
    path("M52 98Q74 88 94 100Q90 113 70 113Q54 111 52 98Z", WEAR.shade, 0.5) +
    limb(`M88 92Q92 82 ${90 + a} 76`, 11) +
    limb(`M100 100Q110 92 ${112 + b} 84`, 11) +
    sole(90 + a, 71, 0.07 + rock * 0.12) +
    sole(114 + b, 78, 0.42 - rock * 0.12) +
    limb(`M60 92Q60 82 ${64 + b} 77`, 9) +
    limb(`M70 91Q74 84 ${78 + a} 80`, 9) +
    paw(65 + b, 74, 0.52) +
    paw(80 + a, 77, 0.7) +
    head({ x: 36, y: 86, turn: -0.49 + rock * 0.06, size: 0.66 }, happy, px * 0.9);
  return placed(13, 11, 0, 0.9, art);
}

/** He takes the remote and changes the channel, and does not look away from it. */
function remote(t: number, px: number): string {
  const up = part(t, 0, 0.14) * (1 - part(t, 0.9, 1));
  const handX = mix(55, 33, up);
  const handY = mix(104, 92, up);
  const press = Math.max(Math.sin(t * 3 * TAU), 0) * up;
  const buttons = [-1.9, 1.9]
    .flatMap((x) => [-3, 0.8, 4.6].map((y) => ellipse(x, y, 1.1, 1.1, "#c9d2dd")))
    .join("");
  const device =
    path("M-1.5 -13H1.500Q4.5 -13 4.5 -10V8Q4.5 11 1.5 11H-1.500Q-4.5 11 -4.5 8V-10Q-4.5 -13 -1.5 -13Z", PLASTIC) +
    ellipse(0, -8.5, 1.9, 1.9, "#ff6b61") +
    buttons;
  let signal = "";
  if (up > 0.9 && press > 0.15) {
    signal += line("M17 66q-1 -6 4 -9", SIGNAL, 2.2);
    if (press > 0.5) signal += line("M10 65q-1 -11 8 -15", SIGNAL, 2.2);
  }
  return (
    cushion() +
    sideTail(0) +
    slouch() +
    paw(98, 97, 0.42) +
    limb(`M48 84Q${mix(42, 34, up)} 88 ${handX} ${handY}`, 9.5) +
    placed(handX - 4, handY - 9 + press, -0.42, 1, device) +
    paw(handX, handY, -0.35) +
    signal +
    head({ x: 66, y: 47, turn: 0.035, size: 0.76 }, { eyes: "open", lids: 0, look: [-3.6 * up, 0], mouth: "plain" }, px)
  );
}

/** Three taps to the edge of the little table, and over it goes. Then he looks at you. */
function cup(t: number, px: number): string {
  const table =
    path("M74 98H103Q105 98 105 100Q105 102 103 102H74Q72 102 72 100Q72 98 74 98Z", WOOD) +
    path("M87 102H91V120H87Z", WOOD);
  const pushed = 6 * part(t, 0.14, 0.2) + 6 * part(t, 0.3, 0.36) + 7 * part(t, 0.48, 0.55);
  const fall = Math.min(1, Math.max(0, (t - 0.55) / 0.14));
  const mug =
    line("M-8 -5q-8 0 -7 6q1 5 8 4", CUP_DARK, 2.6) +
    path("M-9 -11H9L7 11Q0 13 -7 11Z", CUP) +
    ellipse(0, -11, 9, 2.6, COFFEE);
  let tap = "";
  if (t <= 0.68) {
    // Between two taps the paw comes back a little.
    const back =
      5 *
      (part(t, 0.21, 0.25) * (1 - part(t, 0.27, 0.32)) + part(t, 0.37, 0.42) * (1 - part(t, 0.44, 0.49)));
    const x = 71 + pushed - back;
    tap = limb(`M58 98Q64 90 ${x} 91`, 9) + paw(x, 91, 0.17);
  }
  const look: readonly [number, number] = t < 0.55 ? [3.6, 1.5] : t < 0.72 ? [3.6, 3] : [0, 0];
  return (
    table +
    limb("M40 113Q14 116 11 101Q10 91 18 88", 11.5) +
    moved(-22, 0, upright(true, t > 0.68)) +
    placed(84 + pushed + 10 * fall, 87 + 26 * fall * fall, 1.57 * fall, 1, mug) +
    tap +
    head({ x: 40, y: 54, turn: -0.07, size: 0.78 }, { eyes: "open", lids: 0.36, look, mouth: "smug" }, px)
  );
}

/** If it fits, he sits: ears first, then a look to each side, then down again. */
function boxed(t: number, px: number): string {
  const out = part(t, 0.16, 0.32) * (1 - part(t, 0.86, 0.98));
  const pop = mix(0.6, 1, part(t, 0, 0.08));
  const look = 3.8 * (part(t, 0.38, 0.44) - 2 * part(t, 0.54, 0.6) + part(t, 0.7, 0.76));
  const curious: Face = {
    eyes: "wide",
    lids: 0,
    look: [look, 1],
    mouth: "hidden",
    // Low in the box they would stick out through its sides.
    whiskers: out > 0.7,
  };
  const art =
    path("M24 78H104V90H24Z", INSIDE) +
    head({ x: 64 + look * 0.5, y: mix(86, 60, out), turn: 0, size: 0.8 }, curious, px * pop) +
    path("M22 84H106L100 122H28Z", CARD) +
    path("M22 84L10 74L30 72L40 84Z", FLAP) +
    path("M106 84L118 74L98 72L88 84Z", FLAP) +
    path("M58 84H70V97L64 94L58 97Z", TAPE) +
    (out > 0.5 ? paw(44, 85, 0) + paw(84, 85, 0) : "");
  return placed(64, 122, 0, pop, moved(-64, -122, art));
}

const BITES = [0.2, 0.42, 0.64] as const;

/** Stuffed baladi bread in both paws, gone in three bites. The cheeks stay full until the end. */
function ful(t: number, px: number): string {
  const eaten = BITES.filter((at) => t >= at).length;
  // The sandwich comes up to the mouth for each bite.
  const near = Math.max(0, ...BITES.map((at) => 1 - Math.abs((t - at) / 0.07)));
  const chews = eaten > 0 && near === 0 && t < 0.9 ? Math.sin(t * 14 * TAU) : 0;
  const happy = eaten > 0 && near === 0;
  const chewing: Face = {
    eyes: happy ? "closed" : "wide",
    lids: happy ? 1 : 0,
    look: [0, 3],
    mouth: t < BITES[0] && near > 0.2 ? "yawn" : eaten === 3 && t > 0.9 ? "smug" : "plain",
    open: near,
    full: eaten > 0 ? (1 - part(t, 0.85, 0.95)) * (0.75 + 0.25 * chews) : 0,
  };
  const y = mix(93, 80, near);
  const holding = eaten < 3;
  const left = holding ? ([48, y + 5] as const) : ([57, 100] as const);
  const right = holding ? ([82, y + 5] as const) : ([74, 100] as const);
  return (
    cushion() +
    sideTail(Math.sin(t * 3 * TAU) * 0.05) +
    slouch() +
    head({ x: 65, y: 46 + Math.abs(chews) * 0.8 + near * 1.5, turn: 0.03, size: 0.76 }, chewing, px) +
    (holding ? placed(65, y, 0, 1, sandwich(eaten)) : "") +
    limb(`M47 84Q36 96 ${left[0]} ${left[1]}`, 9) +
    limb(`M84 84Q96 96 ${right[0]} ${right[1]}`, 9) +
    paw(left[0], left[1], 0.3) +
    paw(right[0], right[1], -0.3)
  );
}

const LOAVES = [
  {
    filling: "M-19 -4Q-17 -11 -10 -9Q-5 -14 1 -10Q7 -14 12 -9Q18 -10 19 -4Z",
    bread: "M-21 -5H21Q21 13 0 13Q-21 13 -21 -5Z",
  },
  {
    filling: "M-19 -4Q-17 -11 -10 -9Q-6 -11 -4 -5Q0 1 7 0Q10 -4 13 -8Q18 -10 19 -4L6 3H-6Z",
    bread: "M-21 -5H-5Q-2 3 6 2Q10 1 12 -5H21Q21 13 0 13Q-21 13 -21 -5Z",
  },
  {
    filling: "M-17 0Q-15 -5 -11 -2Q-5 5 2 3Q8 5 13 -1Q17 -4 18 0L8 8H-8Z",
    bread: "M-20 0H-12Q-6 8 2 5Q9 7 13 0H20Q17 13 0 13Q-17 13 -20 0Z",
  },
] as const;

/** Half a round loaf with the beans, a little green and tomato. Each bite takes a scoop out of the top. */
function sandwich(eaten: number): string {
  const loaf = LOAVES[Math.min(eaten, 2)] ?? LOAVES[0];
  const toppings =
    eaten === 0
      ? [[-12, -7], [-2, -9], [9, -8]].map(([x = 0, y = 0]) => ellipse(x, y, 3.2, 2.2, FUL_LIGHT)).join("") +
        ellipse(-7, -9.5, 2.6, 1.6, HERB) +
        ellipse(4, -10, 2.8, 1.8, TOMATO) +
        ellipse(14.5, -7.5, 2.4, 1.5, HERB)
      : ellipse(-14, -3.5, 2.6, 1.6, HERB) + ellipse(15.5, -3.5, 2.4, 1.6, TOMATO);
  const crumbs = [[-6, 5.5], [5, 8], [11, 4]]
    .map(([x = 0, y = 0]) => ellipse(x, y, 1.7, 1.1, CRUST_DARK))
    .join("");
  return (
    path(loaf.filling, FUL) +
    toppings +
    path(loaf.bread, CRUST) +
    line("M-15 4Q-10 10 0 10.5", CRUST_DARK, 1.4) +
    crumbs
  );
}
