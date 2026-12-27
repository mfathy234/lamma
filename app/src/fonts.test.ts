/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import { ARABIC_FONTS, FONTS, fontStack } from "./fonts";
import css from "./fonts.css?raw";
import { parsePrefs } from "./prefs";
import rust from "../src-tauri/src/fonts.rs?raw";

const listed = (name: string) => [...(rust.split(`pub const ${name}: Files`)[1]?.split("];")[0] ?? "").matchAll(/^ +\("([\w-]+)"/gm)].map(([, id]) => id);

describe("fonts", () => {
  it("are the same ones here, in the stylesheet and on the websites", () => {
    const latin = FONTS.filter((id) => id !== "windows");
    const arabic = ARABIC_FONTS.filter((id) => id !== "windows");
    expect(listed("LATIN")).toEqual(latin);
    expect(listed("ARABIC")).toEqual(arabic);
    latin.forEach((id) => expect(css).toContain(`"Lamma ${id}"`));
    arabic.forEach((id) => expect(css).toContain(`"Lamma ar ${id}"`));
  });

  it("puts the English one first and ends with Windows", () => {
    expect(fontStack("inter", "cairo")).toBe('"Lamma inter", "Lamma ar cairo", "Segoe UI", Tahoma, sans-serif');
    expect(fontStack("windows", "windows")).toBe('"Segoe UI Variable Text", "Segoe UI", Tahoma, sans-serif');
  });

  it.each([["rubik", "rubik"], ["literata", "noto-naskh-arabic"], ["windows", "windows"], ["geist", "readex-pro"], [undefined, "readex-pro"]])(
    "keeps the Arabic that went with %s before",
    (font, arabicFont) => expect(parsePrefs(JSON.stringify({ look: 2, font }))).toMatchObject({ arabicFont }),
  );
});
