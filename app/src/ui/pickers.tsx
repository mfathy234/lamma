/** The choices that both Settings and the welcome steps offer. Each changes the app at once. */
import type { CSSProperties } from "react";
import { ARABIC_FONTS, ARABIC_NAMES, FONTS, LATIN_NAMES, fontStack } from "../fonts";
import { DEFAULT_PREFS, ICON_SETS, ICON_SIZE, LANGUAGES, MODES, THEMES, type Prefs } from "../prefs";
import { useUi } from "./context";
import { Icon, Logo, type IconName } from "./parts";
import { Select } from "./Select";

export const THEME_NAMES = { lantern: "Lantern", "first-light": "First Light", "night-orbit": "Night Orbit", "paper-fold": "Paper Fold",
  paper: "Paper", "slate-paper": "Slate Paper", cherry: "Cherry", volt: "Volt",
  aurora: "Aurora", graphite: "Graphite", clay: "Clay", dusk: "Dusk", glacier: "Glacier", cobalt: "Cobalt",
} as const;

const SAMPLE_APPS = ["whatsapp", "instagram", "gmail", "teams"] as const;

interface SwitchProps {
  readonly title: string;
  readonly note: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}

export function Switch({ title, note, on, onChange }: SwitchProps) {
  return (
    <label className="setting">
      <span className="what">
        <b>{title}</b>
        <small>{note}</small>
      </span>
      <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

/** A theme as one small dot. */
export function Swatch({ theme }: { readonly theme: Prefs["theme"] }) {
  const { dark } = useUi();
  return <i className="swatch" data-theme={theme} data-mode={dark ? "dark" : "light"} />;
}

export function ThemePicker() {
  const { prefs, change, dark, t } = useUi();
  return (
    <>
      <h3 id="theme-label">{t("Theme", "السمة")}</h3>
      <div className="themes" role="group" aria-labelledby="theme-label">
        {THEMES.map((id) => (
          <button key={id} type="button" className="theme" aria-pressed={prefs.theme === id} onClick={() => change({ theme: id })}>
            <i className="preview" data-theme={id} data-mode={dark ? "dark" : "light"} />
            {THEME_NAMES[id]}
          </button>
        ))}
      </div>
    </>
  );
}

export function IconPicker() {
  const { prefs, change, t } = useUi();
  const icons: Readonly<Record<Prefs["icons"], string>> = {
    original: t("Original logos", "الشعارات الأصلية"),
    round: t("Round", "دائرية"),
    soft: t("Soft colours", "ألوان هادئة"),
    quiet: t("One colour", "لون واحد"),
    tint: t("Theme colour", "لون السمة"),
    ours: t("Lamma icons", "أيقونات Lamma"),
    line: t("Lamma lines", "خطوط Lamma"),
    solid: t("Lamma solid", "Lamma ممتلئة"),
    initials: t("Initials", "أحرف أولى"),
    letters: t("Bright initials", "أحرف ملوّنة"),
  };
  return (
    <>
      <h3 id="icons-label">{t("App icons", "أيقونات التطبيقات")}</h3>
      <div className="choices3 iconsets" role="group" aria-labelledby="icons-label">
        {ICON_SETS.map((set) => (
          <button key={set} type="button" className="choice" aria-pressed={prefs.icons === set} onClick={() => change({ icons: set })}>
            <span className="sample">
              {SAMPLE_APPS.map((id) => <Logo key={id} id={id} set={set} />)}
            </span>
            {icons[set]}
          </button>
        ))}
      </div>
    </>
  );
}

export function IconSizePicker() {
  const { prefs, change, t } = useUi();
  const size = prefs.iconSize;
  return (
    <div className="setting">
      <label className="what" htmlFor="icon-size">
        <b>{t("Icon size", "حجم الأيقونات")}</b>
        <small>{t("Of the apps in the dock.", "لتطبيقات الشريط الجانبي.")}</small>
      </label>
      <span className="slide">
        {size !== DEFAULT_PREFS.iconSize && (
          <button type="button" className="link" onClick={() => change({ iconSize: DEFAULT_PREFS.iconSize })}>
            {t("Reset", "إعادة الضبط")}
          </button>
        )}
        <input
          id="icon-size"
          type="range"
          min={ICON_SIZE.least}
          max={ICON_SIZE.most}
          step={ICON_SIZE.step}
          value={size}
          aria-valuetext={t(`${size} pixels`, `${size} بكسل`)}
          style={{ "--at": `${((size - ICON_SIZE.least) / (ICON_SIZE.most - ICON_SIZE.least)) * 100}%` } as CSSProperties}
          onChange={(event) => change({ iconSize: Number(event.target.value) })}
        />
        <output htmlFor="icon-size">{size}</output>
      </span>
    </div>
  );
}

export function FontPicker() {
  const { prefs, change, t } = useUi();
  const windows = t("Windows font", "خط ويندوز");
  const { font, arabicFont } = prefs;
  const usual = font === DEFAULT_PREFS.font && arabicFont === DEFAULT_PREFS.arabicFont;
  const english = t("English font", "الخط الإنجليزي");
  const arabic = t("Arabic font", "الخط العربي");
  return (
    <>
      <h3>{t("Fonts", "الخطوط")}</h3>
      <div className="setting fontrow">
        <b>{english}</b>
        <Select
          label={english}
          value={font}
          options={FONTS.map((id) => ({ value: id, label: LATIN_NAMES[id] || windows, style: { fontFamily: fontStack(id, arabicFont) } }))}
          onChange={(next) => change({ font: next })}
        />
      </div>
      <div className="setting fontrow">
        <b>{arabic}</b>
        <Select
          label={arabic}
          value={arabicFont}
          options={ARABIC_FONTS.map((id) => ({
            value: id,
            label: ARABIC_NAMES[id] || windows,
            before: <span className="script" lang="ar" aria-hidden="true" style={{ fontFamily: fontStack("windows", id) }}>أهلًا</span>,
          }))}
          onChange={(next) => change({ arabicFont: next })}
        />
      </div>
      <div className="fontsample" role="group" aria-label={t("Preview", "معاينة")}>
        <div lang="en" dir="ltr">
          <b>See you at 7:30?</b>
          <p>I saved you a seat by the window. Bring the photos from Friday.</p>
          <small>Salma · 12 unread · 0123456789</small>
        </div>
        <div lang="ar" dir="rtl">
          <b>نتقابل الساعة ٧:٣٠؟</b>
          <p>حجزت لك مكانًا بجوار النافذة. لا تنسَ صور يوم الجمعة.</p>
          <small>سلمى · ١٢ غير مقروءة</small>
        </div>
      </div>
      {!usual && (
        <button type="button" className="link fontreset" onClick={() => change({ font: DEFAULT_PREFS.font, arabicFont: DEFAULT_PREFS.arabicFont })}>
          {t("Reset fonts", "إعادة ضبط الخطوط")}
        </button>
      )}
    </>
  );
}

export function ModePicker() {
  const { prefs, change, t } = useUi();
  const modes: Readonly<Record<Prefs["mode"], readonly [IconName, string]>> = {
    light: ["sun", t("Light", "فاتح")],
    dark: ["moon", t("Dark", "داكن")],
    system: ["system", t("Match Windows", "مطابقة ويندوز")],
  };
  return (
      <div className="setting">
        <b>{t("Mode", "الوضع")}</b>
        <div className="segment" role="group" aria-label={t("Mode", "الوضع")}>
          {MODES.map((id) => (
            <button key={id} type="button" aria-pressed={prefs.mode === id} onClick={() => change({ mode: id })}>
              <Icon name={modes[id][0]} size={16} />
              {modes[id][1]}
            </button>
          ))}
        </div>
      </div>
  );
}

export function LanguagePicker() {
  const { prefs, change, t } = useUi();
  return (
      <div className="setting">
        <b>{t("Language", "اللغة")}</b>
        <div className="segment" role="group" aria-label={t("Language", "اللغة")}>
          {LANGUAGES.map((id) => (
            <button key={id} type="button" lang={id} aria-pressed={prefs.language === id} onClick={() => change({ language: id })}>
              {id === "ar" ? "العربية" : "English"}
            </button>
          ))}
        </div>
      </div>
  );
}
