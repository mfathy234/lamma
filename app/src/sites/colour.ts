/** Turns the colours of our themes into plain hex and red-green-blue numbers, which the sites expect. */
export type Rgb = readonly [number, number, number];

const channel = (linear: number) => {
  const value = linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, value)) * 255);
};

/** Björn Ottosson's OKLab to sRGB. */
function fromOklch(lightness: number, chroma: number, hue: number): Rgb {
  const angle = (hue * Math.PI) / 180;
  const [a, b] = [chroma * Math.cos(angle), chroma * Math.sin(angle)];
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** Reads `#rrggbb` and `oklch(l c h)`, the two forms in tokens.css. */
export function parseColour(text: string): Rgb | null {
  const hex = /^\s*#([\da-f]{6})\s*$/i.exec(text)?.[1];
  if (hex) return [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;
  const parts = /^\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)\s*$/.exec(text);
  return parts ? fromOklch(Number(parts[1]), Number(parts[2]), Number(parts[3])) : null;
}

/** `share` of `a`, the rest of `b`. */
export const mix = (a: Rgb, b: Rgb, share: number): Rgb =>
  a.map((value, i) => Math.round(value * share + (b[i] ?? 0) * (1 - share))) as unknown as Rgb;

export const hex = (colour: Rgb): string => `#${colour.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
export const triplet = (colour: Rgb): string => colour.join(", ");
export const alpha = (colour: Rgb, opacity: number): string => `rgb(${colour.join(" ")} / ${opacity})`;
