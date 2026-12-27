//! The fonts Lamma can give to the websites, as Latin and Arabic files. The names are those of
//! src/fonts.ts; any other name means the fonts of Windows.
use base64::{Engine, prelude::BASE64_STANDARD};
use serde::Deserialize;

macro_rules! font {
    ($package:literal, $script:literal) => {
        include_bytes!(concat!(
            "../../node_modules/@fontsource-variable/",
            $package,
            "/files/",
            $package,
            "-",
            $script,
            "-wght-normal.woff2"
        ))
    };
}

type Files = &'static [(&'static str, &'static [u8])];

pub const LATIN: Files = &[
    ("geist", font!("geist", "latin")),
    ("inter", font!("inter", "latin")),
    ("figtree", font!("figtree", "latin")),
    ("manrope", font!("manrope", "latin")),
    ("outfit", font!("outfit", "latin")),
    ("plus-jakarta-sans", font!("plus-jakarta-sans", "latin")),
    ("dm-sans", font!("dm-sans", "latin")),
    ("nunito", font!("nunito", "latin")),
    ("lexend", font!("lexend", "latin")),
    ("sora", font!("sora", "latin")),
    ("rubik", font!("rubik", "latin")),
    ("bricolage-grotesque", font!("bricolage-grotesque", "latin")),
    ("atkinson-hyperlegible-next", font!("atkinson-hyperlegible-next", "latin")),
    ("literata", font!("literata", "latin")),
    ("lora", font!("lora", "latin")),
    ("source-serif-4", font!("source-serif-4", "latin")),
    ("jetbrains-mono", font!("jetbrains-mono", "latin")),
];
pub const ARABIC: Files = &[
    ("readex-pro", font!("readex-pro", "arabic")),
    ("cairo", font!("cairo", "arabic")),
    ("alexandria", font!("alexandria", "arabic")),
    ("rubik", font!("rubik", "arabic")),
    ("vazirmatn", font!("vazirmatn", "arabic")),
    ("noto-kufi-arabic", font!("noto-kufi-arabic", "arabic")),
    ("noto-naskh-arabic", font!("noto-naskh-arabic", "arabic")),
    ("el-messiri", font!("el-messiri", "arabic")),
];

const LATIN_RANGE: &str = "U+0-2FF,U+2000-206F,U+20AC,U+2122";
const ARABIC_RANGE: &str = "U+600-6FF,U+FD3E-FD3F";

/// What the person chose for each script.
#[derive(Clone, Default, Deserialize)]
pub struct Fonts {
    pub latin: String,
    pub arabic: String,
}

impl Fonts {
    /// A JavaScript list of `[data, range]`. The files travel as text, because the sites forbid
    /// loading fonts from elsewhere.
    pub fn faces(&self) -> String {
        let face = |files: Files, name: &str, range: &str| {
            let (_, bytes) = files.iter().find(|(known, _)| *known == name)?;
            Some(format!("['{}','{range}']", BASE64_STANDARD.encode(bytes)))
        };
        let faces = [face(LATIN, &self.latin, LATIN_RANGE), face(ARABIC, &self.arabic, ARABIC_RANGE)];
        format!("[{}]", faces.into_iter().flatten().collect::<Vec<_>>().join(","))
    }

    pub fn name(&self) -> String {
        format!("{}+{}", self.latin, self.arabic)
    }
}
