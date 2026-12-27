/**
 * Our own app icons on a 24 by 24 grid. Each is a plain line drawing with one lit part, in the
 * accent colour, like the lamp in our themes. They hint at the app without copying its logo.
 */
import type { ReactNode } from "react";
import type { ServiceId } from "../services";

interface Glyph {
  readonly line: ReactNode;
  readonly lit: ReactNode;
}

const dot = (cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} fill="currentColor" stroke="none" />;

const GLYPHS: Readonly<Record<ServiceId, Glyph>> = {
  whatsapp: {
    line: <path d="M4.2 20l1.3-4.2a8.2 8.2 0 1 1 3 2.9z" />,
    lit: <path d="M9.4 9.3c0 3 2.3 5.3 5.3 5.3" strokeWidth={2.6} />,
  },
  messenger: {
    line: <path d="M12 4c-4.8 0-8.6 3.3-8.6 7.6 0 2.3 1.1 4.3 2.9 5.7v3.2l3-1.7c.9.2 1.8.4 2.7.4 4.8 0 8.6-3.4 8.6-7.6S16.8 4 12 4z" />,
    lit: <path d="M7.9 13.2l2.9-2.9 2.4 2.1 2.9-2.7" strokeWidth={2} />,
  },
  instagram: {
    line: <><rect x="4" y="4" width="16" height="16" rx="5" /><circle cx="12" cy="12" r="3.7" /></>,
    lit: dot(16.3, 7.7, 1.4),
  },
  discord: {
    line: <path d="M9.3 16.3l-1 2c-1.5-.3-2.8-.9-4.1-1.9-.2-3.7.9-7 3.1-10 1.5-.6 3-.8 4.7-.8s3.2.2 4.7.8c2.2 3 3.3 6.3 3.1 10-1.3 1-2.6 1.6-4.1 1.9l-1-2M7.8 15.7c2.7 1.1 5.7 1.1 8.4 0" />,
    lit: <>{dot(9.2, 11.6, 1.5)}{dot(14.8, 11.6, 1.5)}</>,
  },
  teams: {
    line: <><circle cx="9" cy="8" r="3.2" /><path d="M3 19.5v-1.7a4.3 4.3 0 0 1 4.3-4.3h3.4a4.3 4.3 0 0 1 4.3 4.3v1.7" /></>,
    lit: <>{dot(17.3, 9.3, 2.3)}<path d="M18 14.3a3.3 3.3 0 0 1 3 3.3v1.5" /></>,
  },
  meet: {
    line: <rect x="3" y="6.2" width="12.4" height="11.6" rx="3.2" />,
    lit: <path d="M18.2 10.6l2.8-2.2v7.2l-2.8-2.2z" fill="currentColor" />,
  },
  telegram: {
    line: <path d="M20.7 4.3L3.3 11.2l5.4 2.3 1.9 6 3.2-3.7 4.2 3z" />,
    lit: <path d="M8.7 13.5l7-5" />,
  },
  gmail: {
    line: <rect x="3.2" y="5" width="17.6" height="14" rx="3" />,
    lit: <path d="M7.3 15.6V9.2l4.7 3.9 4.7-3.9v6.4" strokeWidth={2} />,
  },
  outlook: {
    line: <path d="M7 7.3V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-5M7.3 6.4l6.7 5 6.7-5" />,
    lit: <circle cx="7" cy="15" r="3.9" strokeWidth={2.2} />,
  },
  "outlook-work": {
    line: <path d="M5.7 8h12.6a2.5 2.5 0 0 1 2.5 2.5v6.5a2.5 2.5 0 0 1-2.5 2.5H5.7A2.5 2.5 0 0 1 3.2 17v-6.5A2.5 2.5 0 0 1 5.7 8zM8.5 8V6.5A2 2 0 0 1 10.5 4.5h3a2 2 0 0 1 2 2V8M3.2 13.2h6M14.8 13.2h6" />,
    lit: <rect x="10.2" y="11.4" width="3.6" height="3.8" rx="1.1" fill="currentColor" stroke="none" />,
  },
  yahoo: {
    line: <path d="M3.5 6.5l5.2 7.6M14 6.5L6.7 19.5" />,
    lit: <><path d="M19 5l-.7 8.3" strokeWidth={2.4} />{dot(17.8, 18, 1.5)}</>,
  },
  icloud: {
    line: <path d="M7.2 18.5a4.2 4.2 0 0 1-.6-8.3 5.7 5.7 0 0 1 11-.4 4.4 4.4 0 0 1-.4 8.7z" />,
    lit: <path d="M9.2 14.5h5.6" strokeWidth={2.2} />,
  },
  proton: {
    line: <path d="M12 3.3l7.3 2.7v5.5c0 4.4-3 7.5-7.3 9.2-4.3-1.7-7.3-4.8-7.3-9.2V6z" />,
    lit: <path d="M8.3 10l3.7 3 3.7-3" strokeWidth={2} />,
  },
  signal: {
    line: <circle cx="12" cy="12" r="8.6" strokeDasharray="3.7 3.054" />,
    lit: dot(12, 12, 4),
  },
  slack: {
    line: <path d="M10.3 4L8.7 20M15.3 4l-1.6 16" />,
    lit: <path d="M4.7 9.3h15M4.3 14.7h15" />,
  },
};

export function GlyphDrawing({ id }: { readonly id: ServiceId }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {GLYPHS[id].line}
      <g className="lit">{GLYPHS[id].lit}</g>
    </svg>
  );
}
