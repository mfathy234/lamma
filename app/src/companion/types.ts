export type Mood = "idle" | "working" | "waiting" | "sleeping";
export type Language = "en" | "ar";
export type TreatId = "belly" | "remote" | "cup" | "box" | "ful";
export type Gesture = "blink" | "slowBlink" | "lookAround" | "flick" | "yawn" | TreatId;

export type Localized = Readonly<Record<Language, string>>;

export interface Treat {
  readonly id: TreatId;
  readonly label: Localized;
}

/** How the picture differs from the resting one. */
export interface Pose {
  readonly look: readonly [number, number];
  readonly lids: number;
  readonly nod: readonly [number, number];
  readonly tail: number;
  readonly yawn: number;
  readonly treat: { readonly id: TreatId; readonly t: number } | null;
}
