// The drawing helpers: each returns SVG markup in the 128x128 art space. Only constants and numbers go in.

export const themed = (name: string, fallback: string): string => `var(--companion-${name}, ${fallback})`;

export const WHITE = "#ffffff";

const n = (value: number): string => String(Math.round(value * 1000) / 1000);
const degrees = (radians: number): string => n((radians * 180) / Math.PI);

export function path(d: string, color: string, opacity = 1): string {
  const fade = opacity < 1 ? `;fill-opacity:${n(opacity)}` : "";
  return `<path d="${d}" style="fill:${color}${fade}"/>`;
}

export function line(d: string, color: string, width: number): string {
  return `<path d="${d}" style="fill:none;stroke:${color};stroke-width:${n(width)};stroke-linecap:round;stroke-linejoin:round"/>`;
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, color: string, opacity = 1): string {
  const fade = opacity < 1 ? `;fill-opacity:${n(opacity)}` : "";
  return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" style="fill:${color}${fade}"/>`;
}

export const group = (body: string, className: string): string => `<g class="${className}">${body}</g>`;

/** Around `x`,`y`, turned (radians) and sized. */
export function placed(x: number, y: number, turn: number, size: number, body: string): string {
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${degrees(turn)}) scale(${n(size)})">${body}</g>`;
}

export function turned(x: number, y: number, turn: number, body: string): string {
  return turn === 0 ? body : `<g transform="rotate(${degrees(turn)} ${n(x)} ${n(y)})">${body}</g>`;
}

export const moved = (x: number, y: number, body: string): string =>
  `<g transform="translate(${n(x)} ${n(y)})">${body}</g>`;

/** The upper eyelid: the top of the eye covered with the coat, along a lash line that sags a little. */
export function lid(
  cx: number,
  cy: number,
  eyeRy: number,
  down: number,
  coat: string,
  ink: string,
  lash: number,
): string {
  const rx = 11.2;
  const ry = eyeRy + 0.7;
  const edge = Math.asin(Math.min(1, Math.max(-1, 2 * down - 1)));
  const from = Math.PI - edge;
  const to = Math.PI * 2 + edge;
  const at = (angle: number) => `${n(cx + rx * Math.cos(angle))} ${n(cy + ry * Math.sin(angle))}`;
  const sag = `${n(cx)} ${n(cy + ry * Math.sin(from) + 9 * down)}`;
  const large = to - from > Math.PI ? 1 : 0;
  return (
    path(`M${at(from)}A${n(rx)} ${n(ry)} 0 ${large} 1 ${at(to)}Q${sag} ${at(from)}Z`, coat) +
    line(`M${at(from)}Q${sag} ${at(to)}`, ink, lash)
  );
}

export function yawn(open: number, ink: string, cheek: string): string {
  const tall = 2 + 7 * open;
  const middle = 87 + tall * 0.6;
  return (
    ellipse(64, middle, 4 + 4 * open, tall, ink) +
    ellipse(64, middle + tall * 0.45, 2.5 + 2.5 * open, tall * 0.42, cheek)
  );
}
