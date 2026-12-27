//! Decides what happens to a web tab's notification. Its text goes straight into the Windows
//! notification and is never stored, logged or sent to our interface.
use std::{
    collections::BTreeMap,
    sync::{Mutex, PoisonError},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::{sharing, tabs::Account, webtabs::UI};

#[derive(Clone, Copy, Debug, Deserialize)]
pub struct AppRule {
    /// Off means nothing at all from this app.
    on: bool,
    /// Off keeps it inside Lamma.
    windows: bool,
    /// Snoozed until then, in milliseconds since 1970.
    until: Option<u64>,
}

/// A time of day that repeats, in minutes after midnight. It may pass midnight.
#[derive(Clone, Copy, Debug, Deserialize)]
pub struct QuietHours {
    on: bool,
    from: u16,
    to: u16,
}

impl QuietHours {
    fn cover(self, minute: u16) -> bool {
        let within = if self.from <= self.to {
            (self.from..self.to).contains(&minute)
        } else {
            minute >= self.from || minute < self.to
        };
        self.on && within
    }
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Rules {
    on: bool,
    show_text: bool,
    pause_while_sharing: bool,
    /// Milliseconds since 1970.
    paused_until: Option<u64>,
    quiet_hours: QuietHours,
    apps: BTreeMap<String, AppRule>,
}

/// Empty until the interface has sent the saved choices.
#[derive(Default)]
pub struct Notifier(Mutex<Option<Rules>>);

impl Notifier {
    pub fn set(&self, rules: Rules) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(rules);
    }

    fn get(&self) -> Option<Rules> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner).clone()
    }
}

#[derive(Clone, Copy)]
struct Now {
    /// Milliseconds since 1970.
    at: u64,
    /// Minutes after midnight here.
    minute: u16,
}

#[cfg(windows)]
fn minute_of_day() -> u16 {
    // SAFETY: takes nothing and returns plain numbers.
    let time = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    time.wHour * 60 + time.wMinute
}

#[cfg(not(windows))]
fn minute_of_day() -> u16 {
    0
}

#[derive(Debug, PartialEq, Eq)]
enum Delivery {
    Drop,
    InApp,
    Windows { show_text: bool },
}

fn decide(rules: Option<&Rules>, id: &str, now: Now, sharing: impl FnOnce() -> bool) -> Delivery {
    // Right after start the choices are not known yet, so stay quiet rather than break one.
    let Some(rules) = rules else {
        return Delivery::InApp;
    };
    let Some(app) = rules.apps.get(id).filter(|app| rules.on && app.on) else {
        return Delivery::Drop;
    };
    let later = |until: Option<u64>| until.is_some_and(|until| now.at < until);
    let paused = later(rules.paused_until) || later(app.until) || rules.quiet_hours.cover(now.minute);
    if !app.windows || paused || (rules.pause_while_sharing && sharing()) {
        return Delivery::InApp;
    }
    Delivery::Windows { show_text: rules.show_text }
}

#[derive(Clone, Serialize)]
struct Notified {
    id: &'static str,
    at: u64,
}

pub fn arrived(app: &AppHandle, account: Account, title: &str, body: &str) {
    let id = account.id;
    let at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64;
    let now = Now { at, minute: minute_of_day() };
    let delivery = decide(app.state::<Notifier>().get().as_ref(), account.service(), now, || sharing::now().is_some());
    if delivery == Delivery::Drop {
        return;
    }
    if let Err(e) = app.emit_to(UI, "notified", Notified { id, at }) {
        eprintln!("could not list a notification: {e}");
    }
    if let Delivery::Windows { show_text } = delivery {
        toast::show(app, id, (show_text && !crate::lock::is_locked(app)).then_some((title, body)));
    }
}

#[cfg(windows)]
mod toast {
    use tauri::{AppHandle, Emitter, Manager};
    use tauri_winrt_notification::Toast;

    use crate::{
        tray,
        webtabs::{Names, UI},
    };

    /// Windows shows notifications only for an app it knows by name.
    pub fn register(app: &AppHandle) -> windows_core::Result<()> {
        let key = format!(r"Software\Classes\AppUserModelId\{}", app.config().identifier);
        windows_registry::CURRENT_USER.create(key)?.set_string("DisplayName", "Lamma")
    }

    pub fn show(app: &AppHandle, id: &'static str, text: Option<(&str, &str)>) {
        let name = app.state::<Names>().of(id);
        let toast = Toast::new(&app.config().identifier);
        let toast = match text {
            Some((title, body)) => toast.title(title).text1(body).text2(&name),
            None => toast.title(&name).text1("New message"),
        };
        let app = app.clone();
        let shown = toast
            .on_activated(move |_| {
                tray::show_window(&app);
                if let Err(e) = app.emit_to(UI, "open-tab", id) {
                    eprintln!("could not open {id}: {e}");
                }
                Ok(())
            })
            .show();
        if let Err(e) = shown {
            eprintln!("could not show a notification for {id}: {e}");
        }
    }
}

#[cfg(not(windows))]
mod toast {
    pub fn show(_: &tauri::AppHandle, _: &'static str, _: Option<(&str, &str)>) {}
    pub fn register(_: &tauri::AppHandle) -> Result<(), std::convert::Infallible> {
        Ok(())
    }
}

pub use toast::register;

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: Now = Now { at: 1_000, minute: 60 };
    const NEVER: QuietHours = QuietHours { on: false, from: 0, to: 1440 };

    fn rules() -> Rules {
        let rule = AppRule { on: true, windows: true, until: None };
        Rules {
            on: true,
            show_text: true,
            pause_while_sharing: true,
            paused_until: None,
            quiet_hours: NEVER,
            apps: BTreeMap::from([("whatsapp".into(), rule), ("instagram".into(), rule)]),
        }
    }

    fn with_whatsapp(on: bool, windows: bool) -> Rules {
        let mut rules = rules();
        rules.apps.insert("whatsapp".into(), AppRule { on, windows, until: None });
        rules
    }

    fn outcome(rules: &Rules, sharing: bool) -> Delivery {
        decide(Some(rules), "whatsapp", NOW, || sharing)
    }

    #[test]
    fn follows_the_switches() {
        let shown = Delivery::Windows { show_text: true };
        assert_eq!(outcome(&rules(), false), shown);
        assert_eq!(outcome(&Rules { on: false, ..rules() }, false), Delivery::Drop);
        assert_eq!(outcome(&with_whatsapp(false, true), false), Delivery::Drop);
        assert_eq!(outcome(&with_whatsapp(true, false), false), Delivery::InApp);
        assert_eq!(outcome(&Rules { show_text: false, ..rules() }, false), Delivery::Windows { show_text: false });
        let others = decide(Some(&with_whatsapp(false, false)), "instagram", NOW, || false);
        assert_eq!(others, shown, "one app's switches do not affect another");
    }

    #[test]
    fn stays_off_the_screen_while_sharing_or_paused() {
        assert_eq!(outcome(&rules(), true), Delivery::InApp);
        assert_ne!(outcome(&Rules { pause_while_sharing: false, ..rules() }, true), Delivery::InApp);
        assert_eq!(outcome(&Rules { paused_until: Some(NOW.at + 1), ..rules() }, false), Delivery::InApp);
        assert_ne!(outcome(&Rules { paused_until: Some(NOW.at), ..rules() }, false), Delivery::InApp);
        assert_eq!(decide(None, "whatsapp", NOW, || false), Delivery::InApp, "choices not loaded yet");
    }
    #[test]
    fn keeps_quiet_hours_also_past_midnight() {
        let night = QuietHours { on: true, from: 22 * 60, to: 7 * 60 };
        assert!([22 * 60, 0, 7 * 60 - 1].into_iter().all(|minute| night.cover(minute)));
        assert!([7 * 60, 12 * 60, 22 * 60 - 1].into_iter().all(|minute| !night.cover(minute)));
        assert!(QuietHours { from: 0, to: 120, on: true }.cover(60) && !QuietHours { from: 0, to: 0, on: true }.cover(0));
        assert_eq!(outcome(&Rules { quiet_hours: night, ..rules() }, false), Delivery::InApp);
    }

    #[test]
    fn snoozes_one_app() {
        let mut rules = rules();
        rules.apps.insert("whatsapp".into(), AppRule { on: true, windows: true, until: Some(NOW.at + 1) });
        assert_eq!(outcome(&rules, false), Delivery::InApp);
        assert_ne!(decide(Some(&rules), "instagram", NOW, || false), Delivery::InApp);
    }
}
