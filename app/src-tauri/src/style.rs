//! Our look on the official websites. The interface writes one stylesheet per tab; this adds it to
//! the page, together with our two fonts. It only ever adds: nothing is read from a page.
use std::{
    collections::BTreeMap,
    sync::{Mutex, PoisonError},
};

use crate::fonts::Fonts;

/// A site whose stylesheet is missing or empty keeps its own look.
#[derive(Default)]
pub struct SiteStyles(Mutex<Look>);

#[derive(Default)]
struct Look {
    sheets: BTreeMap<String, String>,
    fonts: Fonts,
}

impl SiteStyles {
    pub fn set(&self, sheets: BTreeMap<String, String>, fonts: Fonts) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Look { sheets, fonts };
    }

    /// The script that dresses a page of tab `id`. Running it again replaces the look.
    pub fn script(&self, id: &str) -> String {
        let look = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        script(look.sheets.get(id).map_or("", String::as_str), &look.fonts)
    }
}

fn script(css: &str, fonts: &Fonts) -> String {
    let json = |text: &str| serde_json::to_string(text).expect("a string is always valid JSON");
    // An adopted stylesheet works where the site's security policy forbids <style> elements.
    format!(
        "(() => {{
  const key = Symbol.for('centralchat.style');
  const css = {css};
  const font = {font};
  if (!window[key]) {{
    if (!css) return;
    Object.defineProperty(window, key, {{ value: {{ sheet: new CSSStyleSheet(), font: null, faces: [] }} }});
  }}
  const ours = window[key];
  if (ours.font !== font) {{
    ours.faces.forEach((face) => document.fonts.delete(face));
    ours.faces = {faces}.map(([data, unicodeRange]) => {{
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      return new FontFace('CentralChat', bytes, {{ weight: '100 900', unicodeRange }});
    }});
    ours.faces.forEach((face) => document.fonts.add(face));
    ours.font = font;
  }}
  ours.sheet.replaceSync(css);
  if (!document.adoptedStyleSheets.includes(ours.sheet)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, ours.sheet];
}})()",
        css = json(css),
        font = json(&fonts.name()),
        faces = fonts.faces(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fonts::{ARABIC, LATIN};
    use base64::{Engine, prelude::BASE64_STANDARD};

    fn fonts(latin: &str, arabic: &str) -> Fonts {
        Fonts { latin: latin.into(), arabic: arabic.into() }
    }

    #[test]
    fn a_stylesheet_cannot_break_out_of_its_string() {
        let tricky = "a{content:'\"\\\n'}</script>";
        let script = script(tricky, &fonts("geist", "cairo"));
        assert!(script.contains(&serde_json::to_string(tricky).unwrap()));
        assert!(!script.contains("content:'\"\\\n'"));
    }

    #[test]
    fn each_tab_gets_its_own() {
        let styles = SiteStyles::default();
        styles.set(BTreeMap::from([("discord".into(), ":root{--a:1}".into())]), fonts("rubik", "rubik"));
        assert!(styles.script("discord").contains("--a:1"));
        assert!(!styles.script("whatsapp").contains("--a:1"));
    }

    #[test]
    fn each_script_has_its_own_font_and_unknown_ones_are_left_to_windows() {
        let data = |bytes: &[u8]| BASE64_STANDARD.encode(bytes);
        for (latin, file) in LATIN {
            let script = script("a{}", &fonts(latin, "windows"));
            assert!(script.contains(&data(file)) && !script.contains("U+600"), "{latin}");
        }
        for (arabic, file) in ARABIC {
            let script = script("a{}", &fonts("windows", arabic));
            assert!(script.contains(&data(file)) && !script.contains("U+0-2FF"), "{arabic}");
        }
        assert!(script("a{}", &fonts("windows", "windows")).contains("ours.faces = [].map"));
        assert!(!script("a{}", &fonts("');alert(1)//", "")).contains("= ');"));
    }
}
