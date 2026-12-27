/** The fonts to choose from. English and Arabic are chosen apart, and "windows" is what Windows uses. */
export const LATIN_NAMES = {
  geist: "Geist",
  inter: "Inter",
  figtree: "Figtree",
  manrope: "Manrope",
  outfit: "Outfit",
  "plus-jakarta-sans": "Plus Jakarta Sans",
  "dm-sans": "DM Sans",
  nunito: "Nunito",
  lexend: "Lexend",
  sora: "Sora",
  rubik: "Rubik",
  "bricolage-grotesque": "Bricolage Grotesque",
  "atkinson-hyperlegible-next": "Atkinson Hyperlegible",
  literata: "Literata",
  lora: "Lora",
  "source-serif-4": "Source Serif",
  "jetbrains-mono": "JetBrains Mono",
  windows: "",
} as const;
export const ARABIC_NAMES = {
  "readex-pro": "Readex Pro",
  cairo: "Cairo",
  alexandria: "Alexandria",
  rubik: "Rubik",
  vazirmatn: "Vazirmatn",
  "noto-kufi-arabic": "Noto Kufi",
  "noto-naskh-arabic": "Noto Naskh",
  "el-messiri": "El Messiri",
  windows: "",
} as const;

export type Font = keyof typeof LATIN_NAMES;
export type ArabicFont = keyof typeof ARABIC_NAMES;
export const FONTS = Object.keys(LATIN_NAMES) as readonly Font[];
export const ARABIC_FONTS = Object.keys(ARABIC_NAMES) as readonly ArabicFont[];

const SERIF: ReadonlySet<Font> = new Set(["literata", "lora", "source-serif-4"]);

/** Each letter comes from the first font that has it, so the English one leads. */
export function fontStack(latin: Font, arabic: ArabicFont): string {
  const windows = latin === "windows" ? '"Segoe UI Variable Text", ' : "";
  return [
    ...(latin === "windows" ? [] : [`"Lamma ${latin}"`]),
    ...(arabic === "windows" ? [] : [`"Lamma ar ${arabic}"`]),
    `${windows}"Segoe UI"`,
    "Tahoma",
    SERIF.has(latin) ? "serif" : "sans-serif",
  ].join(", ");
}

/** What went with each font while there was one choice for both. */
export const arabicBefore = (font: unknown): ArabicFont =>
  font === "rubik" ? "rubik" : font === "literata" ? "noto-naskh-arabic" : font === "windows" ? "windows" : "readex-pro";
